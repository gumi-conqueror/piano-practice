use midir::{MidiInput, MidiInputConnection};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{Emitter, State, WebviewWindow};

#[derive(Default)]
pub struct MidiState(Arc<Mutex<Option<MidiInputConnection<()>>>>);

#[derive(Serialize)]
pub struct InputPort {
    id: String,
    name: String,
}

#[derive(Clone, Serialize)]
struct NotePacket {
    port: String,
    connection: String,
    data: [u8; 3],
}

fn note_message(message: &[u8]) -> Option<[u8; 3]> {
    let [status, pitch, velocity] = message else {
        return None;
    };
    if matches!(status & 0xf0, 0x80 | 0x90) && *pitch < 128 && *velocity < 128 {
        Some([*status, *pitch, *velocity])
    } else {
        None
    }
}

#[tauri::command]
pub async fn midi_inputs() -> Result<Vec<InputPort>, String> {
    tauri::async_runtime::spawn_blocking(input_ports)
        .await
        .map_err(|error| error.to_string())?
}

fn input_ports() -> Result<Vec<InputPort>, String> {
    let input = MidiInput::new("Piano Practice devices").map_err(|error| error.to_string())?;
    input
        .ports()
        .iter()
        .map(|port| {
            Ok(InputPort {
                id: port.id(),
                name: input.port_name(port).map_err(|error| error.to_string())?,
            })
        })
        .collect()
}

#[tauri::command]
pub async fn midi_connect(
    port_id: String,
    connection_id: String,
    window: WebviewWindow,
    state: State<'_, MidiState>,
) -> Result<(), String> {
    if port_id.is_empty() || port_id.len() > 4096 {
        return Err("Invalid MIDI input identifier".into());
    }
    if !valid_connection_id(&connection_id) {
        return Err("Invalid MIDI connection identifier".into());
    }
    let connection_state = Arc::clone(&state.0);
    tauri::async_runtime::spawn_blocking(move || {
        let input = MidiInput::new("Piano Practice input").map_err(|error| error.to_string())?;
        let port = input
            .find_port_by_id(&port_id)
            .ok_or("The selected MIDI input is no longer available")?;
        let mut connection = connection_state
            .lock()
            .map_err(|_| "MIDI connection lock failed")?;
        *connection = None;
        let opened = input
            .connect(
                &port,
                "Piano Practice notes",
                move |_, message, ()| {
                    if let Some(data) = note_message(message) {
                        // A closed window has no consumer; never retain or retry its input.
                        let _ = window.emit(
                            "midi-note",
                            NotePacket {
                                port: port_id.clone(),
                                connection: connection_id.clone(),
                                data,
                            },
                        );
                    }
                },
                (),
            )
            .map_err(|error| error.to_string())?;
        *connection = Some(opened);
        Ok(())
    })
    .await
    .map_err(|error| error.to_string())?
}

fn valid_connection_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

#[tauri::command]
pub async fn midi_disconnect(state: State<'_, MidiState>) -> Result<(), String> {
    let connection_state = Arc::clone(&state.0);
    tauri::async_runtime::spawn_blocking(move || {
        let mut connection = connection_state
            .lock()
            .map_err(|_| "MIDI connection lock failed")?;
        *connection = None;
        Ok(())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::{note_message, valid_connection_id};

    #[test]
    fn connection_ids_are_bounded_opaque_tokens() {
        assert!(valid_connection_id("8d1f10d1-19c1-4c66-9138-294522739d5e"));
        for id in ["", "a/b", "connection with spaces", &"x".repeat(129)] {
            assert!(!valid_connection_id(id));
        }
    }

    #[test]
    fn only_channel_note_messages_cross_the_window_boundary() {
        assert_eq!(note_message(&[0x90, 60, 100]), Some([0x90, 60, 100]));
        assert_eq!(note_message(&[0x9f, 60, 0]), Some([0x9f, 60, 0]));
        assert_eq!(note_message(&[0x80, 60, 64]), Some([0x80, 60, 64]));
        for message in [
            &[0xb0, 64, 127][..],
            &[0xf0, 1, 2],
            &[0x90, 128, 1],
            &[0x90, 60],
        ] {
            assert_eq!(note_message(message), None, "unexpected input {message:?}");
        }
    }
}
