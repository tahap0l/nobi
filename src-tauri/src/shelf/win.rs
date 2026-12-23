//! Windows: through the shell. What it makes of files for a drag is what comes out of an Explorer window, their
//! picture under the mouse included, and every program takes that.

use std::os::windows::ffi::OsStrExt;
use std::path::PathBuf;

use tauri::WebviewWindow;
use windows::core::{Result, PCWSTR};
use windows::Win32::System::Com::IDataObject;
use windows::Win32::System::Ole::{IDropSource, OleInitialize, OleUninitialize, DROPEFFECT_COPY, DROPEFFECT_NONE};
use windows::Win32::UI::Shell::Common::ITEMIDLIST;
use windows::Win32::UI::Shell::{
    BHID_DataObject, ILCreateFromPathW, ILFree, SHCreateShellItemArrayFromIDLists, SHDoDragDrop,
};

/// Returns once the button is let go: Windows holds the thread for so long, as it does for a menu.
pub fn begin(_: &WebviewWindow, paths: &[PathBuf], over: impl FnOnce(bool) + 'static) {
    over(drag(paths).unwrap_or(false));
}

fn drag(paths: &[PathBuf]) -> Result<bool> {
    let data = data(paths)?;
    // SAFETY: on the main thread, which has begun with OLE already: this counts once more, and off again.
    unsafe {
        OleInitialize(None)?;
        // A drop nobody wanted is one with no effect.
        let effect = SHDoDragDrop(None, &data, None::<&IDropSource>, DROPEFFECT_COPY);
        OleUninitialize();
        Ok(effect? != DROPEFFECT_NONE)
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
