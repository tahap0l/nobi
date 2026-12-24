//! Windows: the picture the shell has for a program, in the start menu or by its file.

use windows::core::{Interface, HSTRING, PWSTR};
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
    DIB_RGB_COLORS, HBITMAP,
};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, CoUninitialize, IBindCtx, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{
    IShellItem, IShellItemImageFactory, SHCreateItemFromParsingName, SIGDN_NORMALDISPLAY, SIIGBF_ICONONLY,
};

use super::{address, as_in_a_file, png, SIDE};

/// `id`: what the start menu knows it by.
pub fn of_program(id: &str) -> Option<String> {
    let place = format!("shell:AppsFolder\\{id}");
    // On a thread of its own: the shell wants its own kind of COM.
    let looked = std::thread::spawn(move || {
        // SAFETY: undone on the same thread below, when nothing of COM is left.
        let ready = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let found = look_up(&place);
        if ready.is_ok() {
            // SAFETY: as above.
            unsafe { CoUninitialize() };
        }
        found
    });
    looked.join().ok()??.1
}

/// The name and the picture of what the shell knows as `path`, if it knows it. For a thread that has COM.
pub fn look_up(path: &str) -> Option<(Option<String>, Option<String>)> {
    // SAFETY: plain shell calls on a thread that has COM; the name is copied and given back.
    unsafe {
        let item: IShellItem = SHCreateItemFromParsingName(&HSTRING::from(path), None::<&IBindCtx>).ok()?;
        let name = item.GetDisplayName(SIGDN_NORMALDISPLAY).ok().and_then(|text: PWSTR| {
            let copy = text.to_string().ok();
            CoTaskMemFree(Some(text.0 as *const _));
            copy.filter(|name| !name.trim().is_empty())
        });
        let size = SIZE { cx: SIDE as i32, cy: SIDE as i32 };
        let bitmap = item.cast::<IShellItemImageFactory>().and_then(|factory| factory.GetImage(size, SIIGBF_ICONONLY));
        let icon = bitmap.ok().and_then(|bitmap| {
            let file = file_of(bitmap);
            let _ = DeleteObject(bitmap.into());
            address("png", &file?)
        });
        Some((name, icon))
    }
}

fn file_of(bitmap: HBITMAP) -> Option<Vec<u8>> {
    let mut about = BITMAP::default();
    // SAFETY: the sizes given are those of the buffers handed over.
    unsafe {
        if GetObjectW(bitmap.into(), size_of::<BITMAP>() as i32, Some(&mut about as *mut _ as *mut _)) == 0 {
            return None;
        }
        let (wide, high) = (about.bmWidth, about.bmHeight.abs());
        if !(1..=256).contains(&wide) || !(1..=256).contains(&high) {
            return None;
        }
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: wide,
                // Less than nothing: the top line first.
                biHeight: -high,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = vec![0u8; (wide * high * 4) as usize];
        let dc = CreateCompatibleDC(None);
        let lines = GetDIBits(dc, bitmap, 0, high as u32, Some(pixels.as_mut_ptr().cast()), &mut info, DIB_RGB_COLORS);
        let _ = DeleteDC(dc);
        if lines != high {
            return None;
        }
        png(wide as u32, &as_in_a_file(pixels))
    }
}
