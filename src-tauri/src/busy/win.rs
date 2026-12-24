// Windows: whom the main thread waits for.
//
// The pages are drawn by WebView2, in processes of its own, and its window lies in each of ours. Windows ties
// the two threads together: a window that is shown, hidden or given the keyboard waits until WebView2 has taken
// note of it. If that one stands still, so does Nobi, and after five seconds Windows used to put a window of its
// own in the place of ours: an empty box with a title bar under the mascot (`no_stand_ins`).
//
// Whom a thread waits for is told by the same call that Task Manager's "Analyze wait chain" makes.

use std::ffi::c_void;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

use windows::core::BOOL;
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
use windows::Win32::System::Diagnostics::Debug::{
    CloseThreadWaitChainSession, GetThreadWaitChain, OpenThreadWaitChainSession, WctAlpcType, WctComActivationType,
    WctComType, WctCriticalSectionType, WctMutexType, WctProcessWaitType, WctSendMessageType, WctSmbIoType,
    WctSocketIoType, WctThreadType, WctThreadWaitType, OPEN_THREAD_WAIT_CHAIN_SESSION_FLAGS, WAITCHAIN_NODE_INFO,
    WAIT_CHAIN_THREAD_OPTIONS, WCT_MAX_NODE_COUNT, WCT_OBJECT_TYPE, WCT_OUT_OF_PROC_COM_FLAG, WCT_OUT_OF_PROC_CS_FLAG,
    WCT_OUT_OF_PROC_FLAG,
};
use windows::Win32::System::Threading::{GetCurrentThreadId, OpenProcess, TerminateProcess, PROCESS_TERMINATE};
use windows::Win32::UI::WindowsAndMessaging::{DisableProcessWindowsGhosting, EnumThreadWindows, IsHungAppWindow};

/// A WebView2 that holds the windows for so long doesn't come back by itself.
const ENOUGH: Duration = Duration::from_secs(30);

/// No window of Windows' own in the place of one of ours that doesn't answer. Before the first window.
pub fn no_stand_ins() {
    // SAFETY: takes nothing and gives nothing back.
    unsafe { DisableProcessWindowsGhosting() };
}

pub fn this_thread() -> u32 {
    // SAFETY: always succeeds.
    unsafe { GetCurrentThreadId() }
}

/// Whether the thread hangs, as Windows sees it: five seconds without looking for a message. In a menu's or a
/// drag's own loop it looks for them, though nothing else gets its turn there. False once it has answered.
pub fn hangs(thread: u32, answer: &Receiver<()>) -> bool {
    unsafe extern "system" fn first(win: HWND, found: LPARAM) -> BOOL {
        // SAFETY: `found` is the `HWND` below, which outlives the call.
        unsafe { *(found.0 as *mut HWND) = win };
        false.into()
    }
    let mut win = HWND::default();
    // SAFETY: the callback writes into `win`, on this thread, before the call returns.
    unsafe {
        let _ = EnumThreadWindows(thread, Some(first), LPARAM(&raw mut win as isize));
    }
    // It has been away for three seconds when this is asked, and has to have been for five.
    for _ in 0..12 {
        // SAFETY: a window that is gone by now is no reason for more than "no".
        if !win.is_invalid() && unsafe { IsHungAppWindow(win) }.as_bool() {
            return true;
        }
        match answer.recv_timeout(Duration::from_millis(250)) {
            Err(RecvTimeoutError::Timeout) => {}
            _ => return false,
        }
    }
    false
}

/// What stands between the thread and its work.
#[derive(Clone, Copy)]
enum Link {
    Thread { process: u32 },
    Thing(WCT_OBJECT_TYPE),
}

/// From the thread to whoever keeps it.
fn chain(thread: u32) -> Vec<Link> {
    struct Session(*mut c_void);
    impl Drop for Session {
        fn drop(&mut self) {
            // SAFETY: opened below, and closed once.
            unsafe { CloseThreadWaitChainSession(self.0) };
        }
    }
    let mut nodes = [WAITCHAIN_NODE_INFO::default(); WCT_MAX_NODE_COUNT as usize];
    let (mut count, mut circle) = (WCT_MAX_NODE_COUNT, BOOL::default());
    let whole =
        WAIT_CHAIN_THREAD_OPTIONS(WCT_OUT_OF_PROC_FLAG.0 | WCT_OUT_OF_PROC_COM_FLAG.0 | WCT_OUT_OF_PROC_CS_FLAG.0);
    // SAFETY: a synchronous session of our own; `count` says how many nodes there is room for, and comes back as
    // how many there are, which may be more than fit.
    let told = unsafe {
        let session = Session(OpenThreadWaitChainSession(OPEN_THREAD_WAIT_CHAIN_SESSION_FLAGS(0), None));
        !session.0.is_null()
            && GetThreadWaitChain(session.0, None, whole, thread, &mut count, nodes.as_mut_ptr(), &mut circle).is_ok()
    };
    if !told {
        return Vec::new();
    }
    let link = |node: &WAITCHAIN_NODE_INFO| {
        if node.ObjectType != WctThreadType {
            return Link::Thing(node.ObjectType);
        }
        // SAFETY: a node of this type holds this member.
        Link::Thread { process: unsafe { node.Anonymous.ThreadObject.ProcessId } }
    };
    nodes.iter().take(count as usize).map(link).collect()
}

const NAMES: [(WCT_OBJECT_TYPE, &str); 10] = [
    (WctCriticalSectionType, "a lock"),
    (WctSendMessageType, "a message to a window"),
    (WctMutexType, "a mutex"),
    (WctAlpcType, "a call to another program"),
    (WctComType, "COM"),
    (WctComActivationType, "COM"),
    (WctThreadWaitType, "a thread"),
    (WctProcessWaitType, "a process"),
    (WctSocketIoType, "the network"),
    (WctSmbIoType, "a network drive"),
];

fn name(thing: WCT_OBJECT_TYPE) -> &'static str {
    NAMES.iter().find(|(kind, _)| *kind == thing).map_or("something", |(_, name)| name)
}

fn program(process: u32) -> String {
    let path = crate::focus::program_of(process);
    let name = path.as_deref().and_then(|path| path.file_name()).map(|name| name.to_string_lossy().into_owned());
    name.unwrap_or_else(|| "a program".into())
}

/// ", waits for a message to a window → msedgewebview2.exe", or nothing where Windows doesn't say.
pub fn waits_for(thread: u32) -> String {
    let chain = chain(thread);
    let said = |link: &Link| match *link {
        Link::Thread { process } => program(process),
        Link::Thing(thing) => name(thing).into(),
    };
    // The first is the thread itself.
    let links: Vec<String> = chain.iter().skip(1).map(said).collect();
    if links.is_empty() {
        return String::new();
    }
    format!(", waits for {}", links.join(" → "))
}

/// Waits until the main thread answers again: false when it is gone. A WebView2 that has held it for `ENOUGH`
/// is ended, and Nobi starts again (`revive::browser_gone`): it would stand still for good.
pub fn until(main: u32, answer: &Receiver<()>, asked: Instant) -> bool {
    let mut ended = false;
    loop {
        match answer.recv_timeout(Duration::from_secs(2)) {
            Ok(()) => return true,
            Err(RecvTimeoutError::Disconnected) => return false,
            Err(RecvTimeoutError::Timeout) => {}
        }
        if ended || asked.elapsed() < ENOUGH {
            continue;
        }
        let browser = crate::revive::browser();
        let holds = |link: &Link| matches!(link, Link::Thread { process } if Some(*process) == browser);
        if let Some(browser) = browser.filter(|_| chain(main).iter().any(holds)) {
            ended = true;
            crate::log::line(format!("WebView2 has held the windows for {} s; ending it", asked.elapsed().as_secs()));
            end(browser);
        }
    }
}

/// Our own WebView2, which nobody else uses: its data folder is Nobi's.
fn end(process: u32) {
    // SAFETY: the handle is closed here, and what it names is the process WebView2 has told us is ours.
    unsafe {
        if let Ok(handle) = OpenProcess(PROCESS_TERMINATE, false, process) {
            let _ = TerminateProcess(handle, 1);
            let _ = CloseHandle(handle);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_thread_that_waits_for_another_is_told_as_that() {
        use windows::Win32::System::Threading::{CreateMutexW, ReleaseMutex, WaitForSingleObject, INFINITE};
        // SAFETY: a mutex of our own, held here and waited for there.
        let mutex = unsafe { CreateMutexW(None, true, None) }.unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        let at = mutex.0 as isize;
        let waits = std::thread::spawn(move || {
            tx.send(this_thread()).unwrap();
            let mutex = windows::Win32::Foundation::HANDLE(at as *mut c_void);
            unsafe {
                WaitForSingleObject(mutex, INFINITE);
                let _ = ReleaseMutex(mutex);
            }
        });
        let thread = rx.recv().unwrap();
        std::thread::sleep(Duration::from_millis(300));
        let said = waits_for(thread);
        unsafe {
            let _ = ReleaseMutex(mutex);
        }
        waits.join().unwrap();
        unsafe {
            let _ = CloseHandle(mutex);
        }
        assert!(said.starts_with(", waits for a mutex → "), "{said:?}");
    }
}
