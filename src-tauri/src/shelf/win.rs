//! Windows: through the shell. What it makes of files for a drag is what comes out of an Explorer window, their
//! picture under the mouse included, and every program takes that.

use std::os::windows::ffi::OsStrExt;
use std::path::PathBuf;

use tauri::WebviewWindow;
use windows::core::{implement, Result, BOOL, HRESULT, PCWSTR};
use windows::Win32::Foundation::{DRAGDROP_S_CANCEL, DRAGDROP_S_DROP, DRAGDROP_S_USEDEFAULTCURSORS, S_OK};
use windows::Win32::System::Com::IDataObject;
use windows::Win32::System::Ole::{
    IDropSource, IDropSource_Impl, OleInitialize, OleUninitialize, DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_NONE,
};
use windows::Win32::System::SystemServices::{MK_LBUTTON, MK_RBUTTON, MODIFIERKEYS_FLAGS};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_ESCAPE};
use windows::Win32::UI::Shell::Common::ITEMIDLIST;
use windows::Win32::UI::Shell::{
    BHID_DataObject, ILCreateFromPathW, ILFree, SHCreateShellItemArrayFromIDLists, SHDoDragDrop,
};

use crate::busy::{self, ByHand};

/// Windows holds the thread until the button is let go, as it does for a menu, and turns in a loop of its own there.
pub fn begin(_: &WebviewWindow, paths: &[PathBuf], over: impl FnOnce(bool) + 'static) {
    let paths = paths.to_vec();
    busy::outside(move || {
        let _carried = ByHand::begin();
        over(drag(&paths).unwrap_or(false));
    });
}

fn drag(paths: &[PathBuf]) -> Result<bool> {
    let data = data(paths)?;
    // SAFETY: on the main thread, which has begun with OLE already: this counts once more, and off again.
    unsafe {
        OleInitialize(None)?;
        // Not one from before.
        GetAsyncKeyState(i32::from(VK_ESCAPE.0));
        // A drop nobody wanted is one with no effect.
        let effect = SHDoDragDrop(None, &data, &IDropSource::from(Hand), DROPEFFECT_COPY);
        OleUninitialize();
        Ok(effect? != DROPEFFECT_NONE)
    }
}

/// Escape calls a drag off. The keys are another program's, though: the island takes none. So the keyboard itself is
/// asked, where the shell's own hand waits to be told.
#[implement(IDropSource)]
struct Hand;

impl IDropSource_Impl for Hand_Impl {
    fn QueryContinueDrag(&self, escape: BOOL, held: MODIFIERKEYS_FLAGS) -> HRESULT {
        // SAFETY: asks for a key. Anything but zero: it is down, or was since this was last asked.
        let escape = escape.as_bool() || unsafe { GetAsyncKeyState(i32::from(VK_ESCAPE.0)) } != 0;
        if escape || held.contains(MK_RBUTTON) {
            DRAGDROP_S_CANCEL
        } else if held.contains(MK_LBUTTON) {
            S_OK
        } else {
            DRAGDROP_S_DROP
        }
    }

    fn GiveFeedback(&self, _: DROPEFFECT) -> HRESULT {
        DRAGDROP_S_USEDEFAULTCURSORS
    }
}

fn data(paths: &[PathBuf]) -> Result<IDataObject> {
    let place = |path: &PathBuf| {
        let name: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
        // SAFETY: the name ends in a zero and is there for the call. Null: nothing lies there.
        unsafe { ILCreateFromPathW(PCWSTR(name.as_ptr())) }.cast_const()
    };
    let places: Vec<*const ITEMIDLIST> = paths.iter().map(place).filter(|place| !place.is_null()).collect();
    // SAFETY: the places are the shell's own, and are given back after it has made its copy of them.
    unsafe {
        let data = SHCreateShellItemArrayFromIDLists(&places).and_then(|all| all.BindToHandler(None, &BHID_DataObject));
        places.iter().for_each(|place| ILFree(Some(*place)));
        data
    }
}
