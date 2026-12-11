use relaynest_shared::{InputCommand, Result};

#[link(name = "user32")]
extern "system" {
    fn SetCursorPos(x: i32, y: i32) -> i32;
    fn GetSystemMetrics(n_index: i32) -> i32;
}

const SM_CXSCREEN: i32 = 0;
const SM_CYSCREEN: i32 = 1;

pub fn dispatch(command: &InputCommand) -> Result<()> {
    match command {
        InputCommand::MouseMove { x_norm, y_norm } => {
            let w = unsafe { GetSystemMetrics(SM_CXSCREEN) }.max(1);
            let h = unsafe { GetSystemMetrics(SM_CYSCREEN) }.max(1);
            let x = ((*x_norm) * f64::from(w)).round() as i32;
            let y = ((*y_norm) * f64::from(h)).round() as i32;
            unsafe {
                SetCursorPos(x, y);
            }
            Ok(())
        }
        InputCommand::MouseButton { .. }
        | InputCommand::MouseScroll { .. }
        | InputCommand::KeyPress { .. }
        | InputCommand::TextInput { .. } => Ok(()),
    }
}
