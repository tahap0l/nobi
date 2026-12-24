//! The microphone, open for as long as a command is being said and not a moment
//! longer. What it hears goes to the caller's memory, 16 000 samples a second,
//! one channel; the system does the converting. It is never written to a file.
//!
//! Windows: WASAPI. macOS: an audio queue (there since long before the oldest
//! macOS Nobi runs on). Linux: the desktop's own recorder, which knows the sound
//! server there is, so that Nobi needs no library a system may not have.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Why there is nothing to hear.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Fault {
    /// No microphone is plugged in, or none is switched on.
    None,
    /// The system does not let Nobi use it.
    Refused,
    /// macOS has just put up its question whether Nobi may: once that is answered, it can be used.
    Asked,
    /// Linux: none of the recorders is installed.
    NoRecorder,
    /// Anything else, as the system says it.
    Other(String),
}

/// When to stop listening: whoever holds it can bring that forward, from any
/// thread, and never put it off.
#[derive(Clone)]
pub struct Stop {
    began: Instant,
    /// Milliseconds after `began`.
    at: Arc<AtomicU64>,
}

impl Stop {
    /// However it goes, the microphone is closed after `most`.
    pub fn within(most: Duration) -> Self {
        Self { began: Instant::now(), at: Arc::new(AtomicU64::new(most.as_millis() as u64)) }
    }

    pub fn now(&self) {
        self.after(Duration::ZERO);
    }

    pub fn after(&self, a_while: Duration) {
        self.at.fetch_min((self.began.elapsed() + a_while).as_millis() as u64, Ordering::AcqRel);
    }

    pub fn is_due(&self) -> bool {
        self.began.elapsed().as_millis() as u64 >= self.at.load(Ordering::Acquire)
    }
}

type Program = dyn Fn(&str) -> std::process::Command;

/// Listens on this thread until `stop`: `hear` gets the sound as it comes in.
///
/// `program` makes the command that starts a recorder on Linux: the app has things
/// to take out of its own surroundings first.
pub fn listen(program: &Program, stop: &Stop, mut hear: impl FnMut(&[i16])) -> Result<(), Fault> {
    system::listen(program, stop, &mut hear)
}

#[cfg(windows)]
mod system {
    use windows::core::{Error, HRESULT};
    use windows::Win32::Foundation::E_ACCESSDENIED;
    use windows::Win32::Media::Audio::{
        eCapture, eConsole, IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator, MMDeviceEnumerator,
        AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_E_DEVICE_INVALIDATED, AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM, AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, WAVEFORMATEX, WAVE_FORMAT_PCM,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    use super::{Duration, Fault, Program, Stop};

    /// What the system keeps for us between two looks: a fifth of a second, in 100 ns.
    const KEPT: i64 = 2_000_000;

    /// ERROR_NOT_FOUND as a COM error: there is no default microphone.
    const NOT_THERE: HRESULT = HRESULT(0x8007_0490_u32 as i32);

    fn fault(err: &Error) -> Fault {
        match err.code() {
            NOT_THERE | AUDCLNT_E_DEVICE_INVALIDATED => Fault::None,
            E_ACCESSDENIED => Fault::Refused,
            _ => Fault::Other(err.message()),
        }
    }

    pub fn listen(_: &Program, stop: &Stop, hear: &mut dyn FnMut(&[i16])) -> Result<(), Fault> {
        // SAFETY: plain COM: it is initialised for this thread first and left at the
        // end, and every pointer handed over lives through its call.
        unsafe {
            let ours = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
            let done = record(stop, hear).map_err(|e| fault(&e));
            if ours {
                CoUninitialize();
            }
            done
        }
    }

    unsafe fn record(stop: &Stop, hear: &mut dyn FnMut(&[i16])) -> windows::core::Result<()> {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let client: IAudioClient = devices.GetDefaultAudioEndpoint(eCapture, eConsole)?.Activate(CLSCTX_ALL, None)?;
        let format = WAVEFORMATEX {
            wFormatTag: WAVE_FORMAT_PCM as u16,
            nChannels: 1,
            nSamplesPerSec: crate::RATE as u32,
            nAvgBytesPerSec: 2 * crate::RATE as u32,
            nBlockAlign: 2,
            wBitsPerSample: 16,
            cbSize: 0,
        };
        let convert = AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;
        client.Initialize(AUDCLNT_SHAREMODE_SHARED, convert, KEPT, 0, &format, None)?;
        let sound: IAudioCaptureClient = client.GetService()?;
        client.Start()?;
        while !stop.is_due() {
            std::thread::sleep(Duration::from_millis(10));
            while sound.GetNextPacketSize()? > 0 {
                let (mut data, mut frames, mut flags) = (std::ptr::null_mut(), 0u32, 0u32);
                sound.GetBuffer(&mut data, &mut frames, &mut flags, None, None)?;
                let many = frames as usize;
                if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || data.is_null() {
                    hear(&vec![0; many]);
                } else {
                    // One channel of 16 bits, as asked for: a sample a frame.
                    hear(std::slice::from_raw_parts(data.cast::<i16>(), many));
                }
                sound.ReleaseBuffer(frames)?;
            }
        }
        client.Stop()
    }
}

#[cfg(target_os = "macos")]
mod system {
    use std::ffi::c_void;
    use std::sync::mpsc;

    use super::{Duration, Fault, Program, Stop};

    #[repr(C)]
    struct Format {
        rate: f64,
        id: u32,
        flags: u32,
        bytes_per_packet: u32,
        frames_per_packet: u32,
        bytes_per_frame: u32,
        channels: u32,
        bits: u32,
        reserved: u32,
    }

    /// AudioQueueBuffer, as AudioQueue.h lays it out.
    #[repr(C)]
    struct Buffer {
        capacity: u32,
        data: *mut c_void,
        size: u32,
        user: *mut c_void,
        packet_capacity: u32,
        packets: *mut c_void,
        packet_count: u32,
    }

    type Queue = *mut c_void;
    type Callback = extern "C" fn(
        user: *mut c_void,
        queue: Queue,
        buffer: *mut Buffer,
        at: *const c_void,
        n: u32,
        d: *const c_void,
    );

    #[link(name = "AudioToolbox", kind = "framework")]
    extern "C" {
        fn AudioQueueNewInput(
            format: *const Format,
            callback: Callback,
            user: *mut c_void,
            run_loop: *mut c_void,
            mode: *const c_void,
            flags: u32,
            queue: *mut Queue,
        ) -> i32;
        fn AudioQueueAllocateBuffer(queue: Queue, bytes: u32, buffer: *mut *mut Buffer) -> i32;
        fn AudioQueueEnqueueBuffer(queue: Queue, buffer: *mut Buffer, n: u32, d: *const c_void) -> i32;
        fn AudioQueueStart(queue: Queue, at: *const c_void) -> i32;
        fn AudioQueueStop(queue: Queue, at_once: u8) -> i32;
        fn AudioQueueDispose(queue: Queue, at_once: u8) -> i32;
    }

    /// 'lpcm', signed whole numbers, packed.
    const PCM: u32 = 0x6C70_636D;
    const WHOLE_AND_PACKED: u32 = 4 | 8;
    /// A thirtieth of a second a buffer.
    const BYTES: u32 = (crate::RATE / 30 * 2) as u32;
    /// kAudioQueueErr_InvalidDevice, and the hardware layer's word for no device ("!dev", "nope").
    const NO_DEVICE: [i32; 3] = [-66_680, 0x2164_6576, 0x6E6F_7065];

    /// On a thread of the queue's own: hands the sound on and the buffer back.
    extern "C" fn filled(
        user: *mut c_void,
        queue: Queue,
        buffer: *mut Buffer,
        _: *const c_void,
        _: u32,
        _: *const c_void,
    ) {
        // SAFETY: `user` is the sender below, which outlives the queue; the
        // buffer is the queue's and holds `size` bytes of 16-bit samples.
        unsafe {
            let line = &*user.cast::<mpsc::Sender<Vec<i16>>>();
            let samples = std::slice::from_raw_parts((*buffer).data.cast::<i16>(), (*buffer).size as usize / 2);
            let _ = line.send(samples.to_vec());
            AudioQueueEnqueueBuffer(queue, buffer, 0, std::ptr::null());
        }
    }

    /// AVAuthorizationStatus: 0 nobody has been asked yet, 1 and 2 no, 3 yes.
    fn permission() -> isize {
        #[link(name = "objc")]
        extern "C" {
            fn objc_getClass(name: *const std::ffi::c_char) -> *mut c_void;
            fn sel_registerName(name: *const std::ffi::c_char) -> *mut c_void;
            fn objc_msgSend();
        }
        #[link(name = "AVFoundation", kind = "framework")]
        extern "C" {
            static AVMediaTypeAudio: *const c_void;
        }
        // SAFETY: a class method that takes one object and gives back a whole
        // number, called with that signature.
        unsafe {
            let ask: extern "C" fn(*mut c_void, *mut c_void, *const c_void) -> isize =
                std::mem::transmute(objc_msgSend as *const ());
            let class = objc_getClass(c"AVCaptureDevice".as_ptr());
            ask(class, sel_registerName(c"authorizationStatusForMediaType:".as_ptr()), AVMediaTypeAudio)
        }
    }

    pub fn listen(_: &Program, stop: &Stop, hear: &mut dyn FnMut(&[i16])) -> Result<(), Fault> {
        match permission() {
            0 => {
                // Opening it is what makes macOS ask. It stays open, unheard, until that is answered.
                let answered = std::thread::Builder::new().name("nobi-mic-ask".into()).spawn(|| {
                    let stop = Stop::within(Duration::from_secs(90));
                    let _ = record(&stop, &mut |_| {
                        if permission() != 0 {
                            stop.now();
                        }
                    });
                });
                Err(answered.map_or_else(|e| Fault::Other(e.to_string()), |_| Fault::Asked))
            }
            1 | 2 => Err(Fault::Refused),
            _ => record(stop, hear),
        }
    }

    fn check(status: i32) -> Result<(), Fault> {
        match status {
            0 => Ok(()),
            s if NO_DEVICE.contains(&s) => Err(Fault::None),
            s => Err(Fault::Other(format!("audio queue {s}"))),
        }
    }

    fn record(stop: &Stop, hear: &mut dyn FnMut(&[i16])) -> Result<(), Fault> {
        let format = Format {
            rate: crate::RATE as f64,
            id: PCM,
            flags: WHOLE_AND_PACKED,
            bytes_per_packet: 2,
            frames_per_packet: 1,
            bytes_per_frame: 2,
            channels: 1,
            bits: 16,
            reserved: 0,
        };
        let (line, sound) = mpsc::channel::<Vec<i16>>();
        let line = Box::new(line);
        let user = std::ptr::from_ref(&*line).cast_mut().cast::<c_void>();
        let mut queue: Queue = std::ptr::null_mut();
        // SAFETY: the format and the sender live to the end of this function, and
        // the queue is disposed of, at once, before it returns.
        unsafe {
            check(AudioQueueNewInput(&format, filled, user, std::ptr::null_mut(), std::ptr::null(), 0, &mut queue))?;
            let started = (0..4)
                .try_for_each(|_| {
                    let mut buffer = std::ptr::null_mut();
                    check(AudioQueueAllocateBuffer(queue, BYTES, &mut buffer))?;
                    check(AudioQueueEnqueueBuffer(queue, buffer, 0, std::ptr::null()))
                })
                .and_then(|()| check(AudioQueueStart(queue, std::ptr::null())));
            if started.is_ok() {
                while !stop.is_due() {
                    if let Ok(samples) = sound.recv_timeout(Duration::from_millis(50)) {
                        hear(&samples);
                    }
                }
            }
            // Stopped at once, it hands nothing over any more: only then may the sender go.
            AudioQueueStop(queue, 1);
            AudioQueueDispose(queue, 1);
            drop(line);
            started
        }
    }
}

#[cfg(target_os = "linux")]
mod system {
    use std::io::Read as _;
    use std::os::unix::process::CommandExt;
    use std::process::{Child, Command, Stdio};
    use std::sync::mpsc;

    use super::{Duration, Fault, Instant, Program, Stop};

    /// PulseAudio's (PipeWire answers it too), PipeWire's own, and ALSA's.
    const RECORDERS: [(&str, &[&str]); 3] = [
        ("parec", &["--format=s16le", "--rate=16000", "--channels=1", "--latency-msec=30", "--client-name=Nobi"]),
        ("pw-record", &["--raw", "--format=s16", "--rate=16000", "--channels=1", "-"]),
        ("arecord", &["-q", "-t", "raw", "-f", "S16_LE", "-r", "16000", "-c", "1", "-"]),
    ];
    /// A recorder that has said nothing for so long has nothing to listen to. A headset
    /// that goes over from music to its microphone may take two seconds to say a word.
    const PATIENCE: Duration = Duration::from_secs(4);

    /// Gone with whoever holds it, however that ends.
    struct Recorder(Child);

    impl Drop for Recorder {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }

    pub fn listen(program: &Program, stop: &Stop, hear: &mut dyn FnMut(&[i16])) -> Result<(), Fault> {
        let mut why = Fault::NoRecorder;
        for (name, args) in RECORDERS {
            match with(program(name), args, stop, hear) {
                Ok(()) => return Ok(()),
                Err(Fault::NoRecorder) => {}
                Err(fault) => why = fault,
            }
            if stop.is_due() {
                return Ok(());
            }
        }
        Err(why)
    }

    fn with(mut command: Command, args: &[&str], stop: &Stop, hear: &mut dyn FnMut(&[i16])) -> Result<(), Fault> {
        command.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null());
        // Should Nobi be killed while it listens, the system takes the recorder with it.
        // SAFETY: between fork and exec only this one call is made, which is allowed there.
        unsafe {
            command.pre_exec(|| {
                libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM);
                Ok(())
            });
        }
        let child = command.spawn().map_err(|e| match e.kind() {
            std::io::ErrorKind::NotFound => Fault::NoRecorder,
            _ => Fault::Other(e.to_string()),
        })?;
        let mut recorder = Recorder(child);
        let mut out = recorder.0.stdout.take().ok_or(Fault::None)?;
        let (line, sound) = mpsc::channel::<Vec<u8>>();
        // Ends with the recorder, whose end of the pipe closes.
        std::thread::Builder::new()
            .name("nobi-mic".into())
            .spawn(move || {
                let mut some = [0u8; 960];
                while let Ok(n @ 1..) = out.read(&mut some) {
                    if line.send(some[..n].to_vec()).is_err() {
                        break;
                    }
                }
            })
            .map_err(|e| Fault::Other(e.to_string()))?;
        let began = Instant::now();
        let mut heard = false;
        let mut left: Vec<u8> = Vec::new();
        while !stop.is_due() {
            match sound.recv_timeout(Duration::from_millis(50)) {
                Ok(bytes) => {
                    heard = true;
                    left.extend(bytes);
                    // Half a sample waits for its other half.
                    let samples: Vec<i16> = left.as_chunks().0.iter().map(|b| i16::from_le_bytes(*b)).collect();
                    left.drain(..2 * samples.len());
                    hear(&samples);
                }
                Err(mpsc::RecvTimeoutError::Timeout) if heard || began.elapsed() < PATIENCE => {}
                Err(_) => return Err(Fault::None),
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_can_only_end_sooner() {
        let stop = Stop::within(Duration::from_secs(60));
        assert!(!stop.is_due());
        stop.after(Duration::from_secs(20));
        stop.after(Duration::from_secs(40));
        assert!(!stop.is_due());
        assert!(stop.at.load(Ordering::Acquire) <= 21_000, "the soonest counts");
        stop.clone().now();
        stop.after(Duration::from_secs(5));
        assert!(stop.is_due());
        assert!(Stop::within(Duration::ZERO).is_due());
    }

    /// Whatever this computer has or lacks, asking for its microphone comes back with
    /// an answer and in time. (A build machine has none; it says which way that was told.)
    #[test]
    fn the_microphone_opens_or_says_why_not() {
        let began = Instant::now();
        let mut heard = 0;
        let stop = Stop::within(Duration::from_millis(600));
        let ended = listen(&|name| std::process::Command::new(name), &stop, |samples| heard += samples.len());
        println!("{ended:?}, {heard} samples");
        assert!(began.elapsed() < Duration::from_secs(8), "{:?}", began.elapsed());
    }
}
