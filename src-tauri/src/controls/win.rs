//! Windows: the sound through its own audio interfaces, and a call or two of Windows' for each of
//! the rest.

use std::ffi::c_void;

use windows::core::{w, IUnknown, Interface, Result, GUID, HRESULT, PCWSTR, PWSTR};
use windows::Win32::Devices::Display::{
    DISPLAYPOLICY_AC, DISPLAYPOLICY_DC, DISPLAY_BRIGHTNESS, IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS,
    IOCTL_VIDEO_SET_DISPLAY_BRIGHTNESS,
};
use windows::Win32::Foundation::{CloseHandle, ERROR_SUCCESS, HANDLE, LPARAM, PROPERTYKEY, WPARAM};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eCapture, eCommunications, eConsole, eMultimedia, eRender, AudioSessionStateActive, EDataFlow, ERole,
    IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator,
    DEVICE_STATE_ACTIVE,
};
use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_FLAGS_AND_ATTRIBUTES, FILE_GENERIC_READ, FILE_GENERIC_WRITE, FILE_SHARE_READ, FILE_SHARE_WRITE,
    OPEN_EXISTING,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ,
};
use windows::Win32::System::Power::{
    GetSystemPowerStatus, PowerClearRequest, PowerCreateRequest, PowerRequestDisplayRequired,
    PowerRequestSystemRequired, PowerSetRequest, SYSTEM_POWER_STATUS,
};
use windows::Win32::System::Registry::{RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_DWORD, RRF_RT_REG_DWORD};
use windows::Win32::System::Shutdown::LockWorkStation;
use windows::Win32::System::Threading::{POWER_REQUEST_CONTEXT_SIMPLE_STRING, REASON_CONTEXT, REASON_CONTEXT_0};
use windows::Win32::System::IO::DeviceIoControl;
use windows::Win32::UI::WindowsAndMessaging::{
    SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
};

use super::{Audio, Mic, Output, Sound};

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

// ── Sound ────────────────────────────────────────────────────────────────────

/// What a device is called in Windows' own settings (`PKEY_Device_FriendlyName`).
const FRIENDLY_NAME: PROPERTYKEY =
    PROPERTYKEY { fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0), pid: 14 };

/// This thread may use COM from here on. One of the pool's: it stays so, and has been before.
fn com() {
    // SAFETY: no pointer is handed in. "It is already" is as good an answer as "it is now".
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
}

fn devices() -> Result<IMMDeviceEnumerator> {
    com();
    // SAFETY: the class and its interface belong together.
    unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }
}

fn id_of(device: &IMMDevice) -> Result<String> {
    // SAFETY: the text is ours to let go, and is copied before.
    unsafe {
        let id = device.GetId()?;
        let text = id.to_string().unwrap_or_default();
        CoTaskMemFree(Some(id.0 as *const c_void));
        Ok(text)
    }
}

fn volume(device: &IMMDevice) -> Result<IAudioEndpointVolume> {
    // SAFETY: a device of `devices`.
    unsafe { device.Activate(CLSCTX_ALL, None) }
}

/// The device programs take when they aren't told: for music and films, for calls …
fn default(flow: EDataFlow, role: ERole) -> Result<IMMDevice> {
    // SAFETY: as above.
    unsafe { devices()?.GetDefaultAudioEndpoint(flow, role) }
}

fn there(flow: EDataFlow) -> Result<Vec<IMMDevice>> {
    // SAFETY: as above.
    unsafe {
        let list = devices()?.EnumAudioEndpoints(flow, DEVICE_STATE_ACTIVE)?;
        Ok((0..list.GetCount()?).filter_map(|i| list.Item(i).ok()).collect())
    }
}

fn sound_of(device: &IMMDevice) -> Result<Sound> {
    let volume = volume(device)?;
    // SAFETY: as above.
    unsafe {
        let level = (volume.GetMasterVolumeLevelScalar()? * 100.0).round().clamp(0.0, 100.0);
        Ok(Sound { level: level as u8, silent: volume.GetMute()?.as_bool() })
    }
}

fn name_of(device: &IMMDevice) -> Result<String> {
    // SAFETY: as above.
    unsafe { Ok(device.OpenPropertyStore(STGM_READ)?.GetValue(&FRIENDLY_NAME)?.to_string()) }
}

pub fn audio() -> Audio {
    let chosen = default(eRender, eMultimedia);
    let chosen_id = chosen.as_ref().ok().and_then(|device| id_of(device).ok()).unwrap_or_default();
    let output = |device: &IMMDevice| -> Result<Output> {
        let id = id_of(device)?;
        Ok(Output { name: name_of(device)?, chosen: id == chosen_id, id })
    };
    // A call may listen to another microphone than everything else.
    let usual: Vec<String> =
        [eConsole, eCommunications].into_iter().filter_map(|role| id_of(&default(eCapture, role).ok()?).ok()).collect();
    let mic = |device: &IMMDevice| -> Result<Mic> {
        let id = id_of(device)?;
        Ok(Mic { off: sound_of(device)?.silent, chosen: usual.contains(&id), id })
    };
    let all = |flow| there(flow).unwrap_or_default();
    Audio {
        sound: chosen.ok().and_then(|device| sound_of(&device).ok()),
        outputs: all(eRender).iter().filter_map(|device| output(device).ok()).collect(),
        mics: all(eCapture).iter().filter_map(|device| mic(device).ok()).collect(),
    }
}

pub fn set_sound(to: u8) -> bool {
    let set = || -> Result<()> {
        // SAFETY: nobody in particular changes it: no context.
        unsafe {
            volume(&default(eRender, eMultimedia)?)?.SetMasterVolumeLevelScalar(f32::from(to) / 100.0, std::ptr::null())
        }
    };
    set().is_ok()
}

pub fn set_silent(on: bool) -> bool {
    // SAFETY: as above.
    let set = || -> Result<()> { unsafe { volume(&default(eRender, eMultimedia)?)?.SetMute(on, std::ptr::null()) } };
    set().is_ok()
}

pub fn set_mic(id: &str, off: bool) -> bool {
    let set = || -> Result<()> {
        let id = wide(id);
        // SAFETY: the id ends with a zero and lives as long as the call.
        unsafe { volume(&devices()?.GetDevice(PCWSTR(id.as_ptr()))?)?.SetMute(off, std::ptr::null()) }
    };
    set().is_ok()
}

/// The programs whose sound from `device` runs at this moment.
fn sessions(device: &IMMDevice) -> Result<Vec<u32>> {
    // SAFETY: a device of `there`, and what it hands out.
    unsafe {
        let all = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)?.GetSessionEnumerator()?;
        let program = |i: i32| -> Result<Option<u32>> {
            let session: IAudioSessionControl2 = all.GetSession(i)?.cast()?;
            let runs = session.GetState()? == AudioSessionStateActive;
            Ok(if runs { Some(session.GetProcessId()?) } else { None })
        };
        Ok((0..all.GetCount()?).filter_map(|i| program(i).ok().flatten()).collect())
    }
}

/// From the sound itself, not from the list Windows keeps of who used the microphone when: a program that
/// crashed is still using it there.
pub fn listeners() -> Option<Vec<String>> {
    let mics = there(eCapture).ok()?;
    Some(super::programs(mics.iter().filter_map(|mic| sessions(mic).ok()).flatten()))
}

pub fn tells_listeners() -> bool {
    true
}

/// Which loudspeaker is the one is said in Windows' settings, and by an interface that is in no
/// document. It has been the same since Windows 7, and every program that switches loudspeakers goes
/// by it. Where it is gone one day it isn't handed out, and nothing is called.
const POLICY: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);
const POLICY_CONFIG: GUID = GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);
/// `SetDefaultEndpoint`: the eleventh of its own functions, after the three every interface has.
const SET_DEFAULT: usize = 3 + 10;
type SetDefault = unsafe extern "system" fn(*mut c_void, PCWSTR, ERole) -> HRESULT;

pub fn choose_output(id: &str) -> bool {
    let id = wide(id);
    let choose = || -> Result<()> {
        com();
        // SAFETY: the interface was handed out under its own number, so its functions are where they
        // have always been; `policy` lets go of it. The id lives as long as the calls.
        unsafe {
            let any: IUnknown = CoCreateInstance(&POLICY, None, CLSCTX_ALL)?;
            let mut raw = std::ptr::null_mut();
            any.query(&POLICY_CONFIG, &mut raw).ok()?;
            let policy = IUnknown::from_raw(raw);
            let functions = *(policy.as_raw() as *const *const SetDefault);
            for role in [eConsole, eMultimedia, eCommunications] {
                (*functions.add(SET_DEFAULT))(policy.as_raw(), PCWSTR(id.as_ptr()), role).ok()?;
            }
        }
        Ok(())
    };
    choose().is_ok()
}

// ── The screen ───────────────────────────────────────────────────────────────

/// The built-in screen's light, after it was set to `to` if there is one.
fn light(to: Option<u8>) -> Result<u8> {
    // SAFETY: the handle is closed here, and every buffer has the size that is said.
    unsafe {
        let access = (FILE_GENERIC_READ | FILE_GENERIC_WRITE).0;
        let share = FILE_SHARE_READ | FILE_SHARE_WRITE;
        let plain = FILE_FLAGS_AND_ATTRIBUTES(0);
        // There only where a screen is built in.
        let screen = CreateFileW(w!("\\\\.\\LCD"), access, share, None, OPEN_EXISTING, plain, None)?;
        let size = std::mem::size_of::<DISPLAY_BRIGHTNESS>() as u32;
        let mut read = 0u32;
        let mut light = DISPLAY_BRIGHTNESS::default();
        let done = match to {
            Some(to) => {
                let both = (DISPLAYPOLICY_AC | DISPLAYPOLICY_DC) as u8;
                light = DISPLAY_BRIGHTNESS { ucDisplayPolicy: both, ucACBrightness: to, ucDCBrightness: to };
                let what = &light as *const DISPLAY_BRIGHTNESS as *const c_void;
                let set = IOCTL_VIDEO_SET_DISPLAY_BRIGHTNESS;
                DeviceIoControl(screen, set, Some(what), size, None, 0, Some(&mut read), None)
            }
            None => {
                let into = &mut light as *mut DISPLAY_BRIGHTNESS as *mut c_void;
                let ask = IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS;
                DeviceIoControl(screen, ask, None, 0, Some(into), size, Some(&mut read), None)
            }
        };
        let _ = CloseHandle(screen);
        done?;
        let on_cable = i32::from(light.ucDisplayPolicy) == DISPLAYPOLICY_AC as i32;
        Ok(if on_cable { light.ucACBrightness } else { light.ucDCBrightness }.min(100))
    }
}

pub fn brightness() -> Option<u8> {
    light(None).ok()
}

pub fn set_brightness(to: u8) -> bool {
    light(Some(to)).is_ok()
}

const LOOK: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize");

pub fn dark() -> Option<bool> {
    let (mut light, mut size) = (0u32, 4u32);
    let into = &mut light as *mut u32 as *mut c_void;
    // SAFETY: four bytes for a number of four bytes.
    let read = unsafe {
        let name = w!("AppsUseLightTheme");
        RegGetValueW(HKEY_CURRENT_USER, LOOK, name, RRF_RT_REG_DWORD, None, Some(into), Some(&mut size))
    };
    (read == ERROR_SUCCESS).then_some(light == 0)
}

/// Programs, the taskbar and the start menu, as Windows' own settings do it.
pub fn set_dark(on: bool) -> bool {
    let light = u32::from(!on);
    let what = &light as *const u32 as *const c_void;
    let set = |name: PCWSTR| {
        // SAFETY: four bytes, as said.
        unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, LOOK, name, REG_DWORD.0, Some(what), 4) == ERROR_SUCCESS }
    };
    let done = set(w!("AppsUseLightTheme")) && set(w!("SystemUsesLightTheme"));
    // Every window hears of it. A window that hangs must not hold this up: hence the time.
    // SAFETY: the text is a constant.
    unsafe {
        let what = LPARAM(w!("ImmersiveColorSet").as_ptr() as isize);
        SendMessageTimeoutW(HWND_BROADCAST, WM_SETTINGCHANGE, WPARAM(0), what, SMTO_ABORTIFHUNG, 200, None);
    }
    done
}

// ── The lock, and a picture ──────────────────────────────────────────────────

pub fn can_lock() -> bool {
    true
}

pub fn lock() -> bool {
    // SAFETY: nothing is handed in.
    unsafe { LockWorkStation() }.is_ok()
}

const CAMERA: &str = "ms-screenclip";

pub fn can_shoot() -> bool {
    crate::sys::scheme_handler(CAMERA).is_some()
}

/// The Snipping Tool. Windows 11 wants to be told what for; Windows 10 knows the bare address alone.
pub fn shoot() -> bool {
    let build = sysinfo::System::kernel_version().ok().and_then(|build| build.parse::<u32>().ok()).unwrap_or(0);
    let how = "//capture/image?rectangle&enabledModes=SnippingAllModes&user-agent=Nobi";
    crate::sys::open_app_link(&format!("{CAMERA}:{}", if build >= 22_000 { how } else { "" }))
}

// ── Awake ────────────────────────────────────────────────────────────────────

/// Keeps the computer awake for as long as it lives. Not `SetThreadExecutionState`: that belongs to
/// a thread, and a thread of the pool ends when it has nothing to do.
pub struct Hold(HANDLE);

// SAFETY: a power request belongs to the program, not to a thread.
unsafe impl Send for Hold {}

impl Hold {
    /// `screen`: the screen stays lit, too. None: Windows won't have it.
    pub fn new(why: &str, screen: bool) -> Option<Hold> {
        let mut why = wide(why);
        let context = REASON_CONTEXT {
            // POWER_REQUEST_CONTEXT_VERSION
            Version: 0,
            Flags: POWER_REQUEST_CONTEXT_SIMPLE_STRING,
            Reason: REASON_CONTEXT_0 { SimpleReasonString: PWSTR(why.as_mut_ptr()) },
        };
        // SAFETY: Windows copies the reason; the request is ours, and `drop` closes it.
        unsafe {
            let hold = Hold(PowerCreateRequest(&context).ok()?);
            PowerSetRequest(hold.0, PowerRequestSystemRequired).ok()?;
            if screen {
                PowerSetRequest(hold.0, PowerRequestDisplayRequired).ok()?;
            }
            Some(hold)
        }
    }
}

impl Drop for Hold {
    fn drop(&mut self) {
        // SAFETY: made in `new` and closed here alone. Clearing what was never set is only refused.
        unsafe {
            let _ = PowerClearRequest(self.0, PowerRequestDisplayRequired);
            let _ = PowerClearRequest(self.0, PowerRequestSystemRequired);
            let _ = CloseHandle(self.0);
        }
    }
}

pub fn on_battery() -> bool {
    let mut power = SYSTEM_POWER_STATUS::default();
    // SAFETY: it fills what it is given. 0: no cable; 1: a cable; 255: it doesn't know.
    unsafe { GetSystemPowerStatus(&mut power) }.is_ok() && power.ACLineStatus == 0
}
