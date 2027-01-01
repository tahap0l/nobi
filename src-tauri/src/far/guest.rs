//! The door for what agents on other machines say.
//!
//! On this computer a relay connects to Nobi, says one event and waits for the word on it. One on another machine does
//! the same there, and the line (`child.rs`) carries both: here stands a `Caller` in its place, which the door (`pipe.rs`)
//! can't tell from a relay but for the `Guest` that comes with it. The guest knows whose machine it is, has the event
//! judged as one of that machine's (`whose.rs`), and sees to it that the machine keeps to its share (`flood.rs`).

use std::io;
use std::pin::Pin;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};
use tokio::sync::mpsc::UnboundedReceiver;

use super::child::Speaker;
use super::flood::Flood;
use crate::whose;

/// So long a word may be on its way. A line that is gone is found out before that (`BUSY` in child.rs, three times), and
/// until then nobody knows whether it got there.
const ON_ITS_WAY: Duration = Duration::from_secs(60);

/// Whose an event is that came from another machine.
pub struct Guest {
    /// The folder the session works in, as that machine has it.
    pub folder: String,
    /// That machine's own places.
    whose: whose::Machine,
    share: Arc<Mutex<Flood>>,
}

impl Guest {
    pub fn new(whose: whose::Machine, folder: String, share: Arc<Mutex<Flood>>) -> Self {
        Self { folder, whose, share }
    }

    fn share(&self) -> MutexGuard<'_, Flood> {
        self.share.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Does `work`, which is about this machine, on its account.
    pub fn judges<T>(&self, work: impl FnOnce() -> T) -> T {
        let began = Instant::now();
        let done = whose::on(self.whose.clone(), work);
        self.share().worked(began.elapsed(), Instant::now());
        done
    }

    /// Whether there is place in the history for a line of its.
    pub fn may_be_kept(&self) -> bool {
        self.share().may_be_kept(Instant::now())
    }

    /// Whether the user is told of something that they haven't asked to be told of.
    pub fn may_tell(&self) -> bool {
        self.share().may_tell(Instant::now())
    }
}

/// What the line says of a relay there.
#[derive(Debug, PartialEq)]
pub enum Heard {
    /// A word has reached it.
    Reached,
    /// It has hung up.
    Gone,
}

/// A relay there, as the door has one of this computer.
pub struct Caller {
    number: u64,
    speaker: Speaker,
    heard: UnboundedReceiver<Heard>,
    is_over: bool,
}

impl Caller {
    pub fn new(number: u64, speaker: Speaker, heard: UnboundedReceiver<Heard>) -> Self {
        Self { number, speaker, heard, is_over: false }
    }

    /// Says a word, and whether it got there: what was written into a line may never arrive.
    async fn says(&mut self, word: &str) -> bool {
        if self.is_over || !self.speaker.word(self.number, word) {
            return false;
        }
        match tokio::time::timeout(ON_ITS_WAY, self.heard.recv()).await {
            Ok(Some(Heard::Reached)) => true,
            _ => {
                self.is_over = true;
                false
            }
        }
    }

    fn ends(&mut self) {
        if !std::mem::replace(&mut self.is_over, true) {
            self.speaker.nothing_more(self.number);
        }
    }
}

impl crate::pipe::Conn for Caller {
    async fn close(&mut self) {
        self.ends();
    }

    async fn takes(&mut self, line: &str) -> bool {
        self.says(line.trim_end()).await
    }
}

/// Whoever let go of it has nothing more to say.
impl Drop for Caller {
    fn drop(&mut self) {
        self.ends();
    }
}

/// Nothing is read from it but that it hung up.
impl AsyncRead for Caller {
    fn poll_read(mut self: Pin<&mut Self>, cx: &mut Context<'_>, _: &mut ReadBuf<'_>) -> Poll<io::Result<()>> {
        loop {
            match self.heard.poll_recv(cx) {
                Poll::Pending => return Poll::Pending,
                // To a word nobody waits for any more.
                Poll::Ready(Some(Heard::Reached)) => {}
                Poll::Ready(Some(Heard::Gone) | None) => {
                    self.is_over = true;
                    return Poll::Ready(Ok(()));
                }
            }
        }
    }
}

/// A word goes by `takes`, which knows whether it got there. There is no other way.
impl AsyncWrite for Caller {
    fn poll_write(self: Pin<&mut Self>, _: &mut Context<'_>, _: &[u8]) -> Poll<io::Result<usize>> {
        Poll::Ready(Err(io::ErrorKind::Unsupported.into()))
    }

    fn poll_flush(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<io::Result<()>> {
        Poll::Ready(Ok(()))
    }

    fn poll_shutdown(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<io::Result<()>> {
        Poll::Ready(Ok(()))
    }
}

#[cfg(test)]
impl Guest {
    /// Somebody at `home` on another machine, in `folder`.
    pub fn at(home: &str, folder: &str) -> Self {
        let whose = whose::Machine { home: home.into(), ..whose::Machine::default() };
        Self::new(whose, folder.into(), Arc::new(Mutex::new(Flood::new(Instant::now()))))
    }
}
