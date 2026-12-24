// Windows: the named pipe `\\.\pipe\nobi-<sid>`, one instance per connection.
//
// Named pipes share one machine-wide namespace. The SID in the name keeps two
// accounts apart, an explicit DACL lets only this user (and SYSTEM) open it,
// remote clients are refused, and `first_pipe_instance` means we never serve on
// a name somebody else got to first. nobi-hook additionally checks that the
// process serving the pipe runs as the same user before it sends anything.

use std::ffi::c_void;
use std::os::windows::io::{AsHandle, AsRawHandle};
use std::sync::OnceLock;
use std::time::Duration;

use tauri::AppHandle;
use tokio::net::windows::named_pipe::{NamedPipeServer, ServerOptions};
use windows::core::PCWSTR;
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Security::Authorization::ConvertStringSecurityDescriptorToSecurityDescriptorW;
use windows::Win32::Security::{PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES};
use windows::Win32::Storage::FileSystem::FlushFileBuffers;

use super::{Conn, Shut};
use crate::log;

/// How long closing waits for the relay to read what we wrote.
const FLUSH_TIMEOUT: Duration = Duration::from_secs(2);

impl Conn for NamedPipeServer {
    async fn close(&mut self) {
        // DisconnectNamedPipe throws away whatever the relay has not read yet,
        // and tokio's flush returns at once. A rule answers within microseconds
        // of the request, possibly before the relay is back in ReadFile, so wait
        // for it with FlushFileBuffers first: on a copy of the handle, off the
        // async threads, and not for long — a relay that stopped reading is cut
        // off as before. With nothing written it returns at once.
        if let Ok(copy) = self.as_handle().try_clone_to_owned() {
            let flush = tokio::task::spawn_blocking(move || {
                // SAFETY: `copy` is an open handle to this pipe instance until it drops.
                let _ = unsafe { FlushFileBuffers(HANDLE(copy.as_raw_handle())) };
            });
            let _ = tokio::time::timeout(FLUSH_TIMEOUT, flush).await;
        }
        let _ = self.disconnect();
    }
}

/// `\\.\pipe\nobi-<sid>` — must match nobi-hook's `pipe_path()` exactly.
fn pipe_name() -> String {
    let key = crate::win_user::current_user_sid()
        .unwrap_or_else(|| std::env::var("USERNAME").unwrap_or_else(|_| "user".into()));
    format!(r"\\.\pipe\nobi-{key}")
}

/// Security attributes for the pipe: only this user (and SYSTEM) may open it.
/// The default DACL for a named pipe also grants Everyone read access; an explicit
/// one leaves nothing to reason about. Built once and kept for the process life.
struct PipeSecurity(SECURITY_ATTRIBUTES);
// The descriptor is immutable after creation and only ever read by CreateNamedPipe.
unsafe impl Send for PipeSecurity {}
unsafe impl Sync for PipeSecurity {}

fn pipe_security() -> Option<&'static PipeSecurity> {
    static CELL: OnceLock<Option<PipeSecurity>> = OnceLock::new();
    CELL.get_or_init(|| {
        let sid = crate::win_user::current_user_sid()?;
        let sddl: Vec<u16> = format!("D:P(A;;GA;;;{sid})(A;;GA;;;SY)").encode_utf16().chain([0]).collect();
        let mut sd = PSECURITY_DESCRIPTOR::default();
        // SDDL_REVISION_1
        unsafe { ConvertStringSecurityDescriptorToSecurityDescriptorW(PCWSTR(sddl.as_ptr()), 1, &mut sd, None) }
            .ok()?;
        Some(PipeSecurity(SECURITY_ATTRIBUTES {
            nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
            lpSecurityDescriptor: sd.0,
            bInheritHandle: false.into(),
        }))
    })
    .as_ref()
}

fn create_instance(name: &str, first: bool) -> std::io::Result<NamedPipeServer> {
    let mut options = ServerOptions::new();
    // first_pipe_instance also means we refuse to join a pipe somebody else
    // already owns under our name, rather than serving on top of it.
    options.first_pipe_instance(first).reject_remote_clients(true);
    match pipe_security() {
        // SAFETY: the attributes point at a descriptor that lives for the process.
        Some(sec) => unsafe { options.create_with_security_attributes_raw(name, &sec.0 as *const _ as *mut c_void) },
        None => {
            log::line("pipe: no explicit DACL (SID unavailable) — using the default");
            options.create(name)
        }
    }
}

/// Why no instance could be made, as far as that says what to do.
fn why_not(name: &str, err: &std::io::Error) -> Shut {
    /// To whoever wants to be the first on a pipe that is there already.
    const ACCESS_DENIED: i32 = 5;
    /// The pipe's first maker lets there be no more of them.
    const PIPE_BUSY: i32 = 231;
    match err.raw_os_error() {
        Some(ACCESS_DENIED | PIPE_BUSY) => Shut::Held,
        _ => Shut::Refused(name.to_string(), err.to_string()),
    }
}

/// An instance to listen on, whatever it takes: without one Nobi stands on the screen and
/// hears nothing. `first`: nobody else may have the name, and a Nobi that is just ending, or
/// has just been updated, may not have let go of it yet.
async fn instance(app: &AppHandle, name: &str, first: bool) -> NamedPipeServer {
    let mut tries = 0;
    loop {
        match create_instance(name, first) {
            Ok(server) => {
                if tries > 0 {
                    log::line(format!("the relay pipe is open again, after {tries} tries"));
                }
                super::opened(app);
                return server;
            }
            Err(err) => {
                if tries == 0 {
                    log::line(format!("cannot open the relay pipe, trying again: {err}"));
                }
                super::shut(app, tries, why_not(name, &err));
                tokio::time::sleep(super::pause(tries)).await;
                tries += 1;
            }
        }
    }
}

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let name = pipe_name();
        let mut server = instance(&app, &name, true).await;
        loop {
            if let Err(err) = server.connect().await {
                // Such an instance never connects again: another takes its place.
                log::line(format!("the relay pipe lost an instance: {err}"));
                tokio::time::sleep(super::pause(0)).await;
                server = instance(&app, &name, false).await;
                continue;
            }
            // Hand the connected instance to a task and listen on a fresh one: made before
            // that, so that there is always one to connect to, but not waited for.
            match create_instance(&name, false) {
                Ok(next) => super::accept(app.clone(), std::mem::replace(&mut server, next)),
                Err(_) => {
                    super::accept(app.clone(), server);
                    server = instance(&app, &name, false).await;
                }
            }
        }
    });
}
