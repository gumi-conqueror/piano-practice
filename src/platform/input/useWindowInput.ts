import { onScopeDispose } from 'vue';
import type { DispatchPractice } from '../../practice/commands.ts';

export function useWindowInput(dispatch: DispatchPractice) {
  const hide = () => {
    if (document.hidden) dispatch({ kind: 'interrupt', reason: 'hidden' });
  };
  const blur = () => dispatch({ kind: 'interrupt', reason: 'focus-lost' });
  const finish = () => dispatch({ kind: 'finish' });
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('blur', blur);
  window.addEventListener('pagehide', finish);
  onScopeDispose(() => {
    document.removeEventListener('visibilitychange', hide);
    window.removeEventListener('blur', blur);
    window.removeEventListener('pagehide', finish);
  });
}
