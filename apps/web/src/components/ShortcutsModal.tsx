import { Modal } from './ui/Modal.js';
import { Kbd } from './ui/Primitives.js';

const SHORTCUTS: Array<{ keys: string[]; description: string }> = [
  { keys: ['Ctrl / ⌘', 'K'], description: 'Open Command Palette' },
  { keys: ['N'], description: 'Go to Create Game Studio' },
  { keys: ['G', 'P'], description: 'Go to My Projects Library' },
  { keys: ['G', 'H'], description: 'Go to Home Landing Page' },
  { keys: ['G', 'S'], description: 'Go to Settings & Diagnostics' },
  { keys: ['Ctrl / ⌘', 'Enter'], description: 'Submit prompt in Create Studio' },
  { keys: ['?'], description: 'Show this Keyboard Shortcuts sheet' },
  { keys: ['Esc'], description: 'Close open dialog or popover' },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      title="Keyboard Shortcuts"
      subtitle="Navigate AI Game Factory without leaving the keyboard."
      onClose={onClose}
    >
      <div className="table-scroll">
        <table className="data-table">
          <tbody>
            {SHORTCUTS.map((item) => (
              <tr key={item.description}>
                <td>{item.description}</td>
                <td>
                  <span className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                    {item.keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
