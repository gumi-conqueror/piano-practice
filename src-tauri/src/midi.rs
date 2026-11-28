//! Native MIDI input through `midir`. One connection at a time; note messages stream to the
//! frontend through a per-connection channel, so a closed connection can never deliver late.

use midir::{MidiInput, MidiInputConnection};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{State, ipc::Channel};

#[derive(Default)]
pub struct MidiConnection(Arc<Mutex<Option<MidiInputConnection<()>>>>);

#[derive(Serialize)]
pub struct Port {
    id: String,
    name: String,
}

/// Keeps only three-byte Note On/Off messages.
fn note_message(message: &[u8]) -> Option<[u8; 3]> {
    match *message {
        [status, pitch, velocity]
            if matches!(status & 0xf0, 0x80 | 0x90) && pitch < 128 && velocity < 128 =>
        {
            Some([status, pitch, velocity])
        }
        _ => None,
    }
}

fn error(cause: impl ToString) -> String {
    cause.to_string()
}

// Driver calls can block, so they run off the async runtime's worker threads.
#[tauri::command]
pub async fn midi_inputs() -> Result<Vec<Port>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let input = MidiInput::new("Piano Practice").map_err(error)?;
        input
            .ports()
            .iter()
            .map(|port| {
                Ok(Port {
                    id: port.id(),
                    name: input.port_name(port).map_err(error)?,
                })
            })
            .collect()
    })
    .await
    .map_err(error)?
}

#[tauri::command]
pub async fn midi_connect(
    port_id: String,
    on_note: Channel<[u8; 3]>,
    state: State<'_, MidiConnection>,
) -> Result<(), String> {
    let slot = Arc::clone(&state.0);
    tauri::async_runtime::spawn_blocking(move || {
        let mut connection = slot.lock().map_err(error)?;
        *connection = None;
        let input = MidiInput::new("Piano Practice").map_err(error)?;
        let port = input
            .find_port_by_id(&port_id)
            .ok_or("The MIDI input is no longer available")?;
        let opened = input
            .connect(
                &port,
                "Piano Practice notes",
                move |_, message, ()| {
                    if let Some(data) = note_message(message) {
                        // A closed window has no listener; dropping the note is correct.
                        let _ = on_note.send(data);
                    }
                },
                (),
            )
            .map_err(error)?;
        *connection = Some(opened);
        Ok(())
    })
    .await
    .map_err(error)?
}

#[tauri::command]
pub async fn midi_disconnect(state: State<'_, MidiConnection>) -> Result<(), String> {
    let slot = Arc::clone(&state.0);
    tauri::async_runtime::spawn_blocking(move || {
        *slot.lock().map_err(error)? = None;
        Ok(())
    })
    .await
    .map_err(error)?
}

#[cfg(test)]
mod tests {
    use super::note_message;

    #[test]
    fn only_note_messages_reach_the_frontend() {
        assert_eq!(note_message(&[0x90, 60, 100]), Some([0x90, 60, 100]));
        assert_eq!(note_message(&[0x9f, 60, 0]), Some([0x9f, 60, 0]));
        assert_eq!(note_message(&[0x80, 60, 64]), Some([0x80, 60, 64]));
        for message in [
            &[0xb0, 64, 127][..],
            &[0xf0, 1, 2],
            &[0x90, 128, 1],
            &[0x90, 60],
        ] {
            assert_eq!(note_message(message), None, "{message:?}");
        }
    }
}
