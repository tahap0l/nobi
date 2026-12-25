//! macOS: the picture Finder shows for a program.

use objc2::rc::autoreleasepool;
use objc2::AnyThread;
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSDeviceRGBColorSpace, NSGraphicsContext, NSWorkspace};
use objc2_foundation::{NSDictionary, NSPoint, NSRect, NSSize, NSString};

use super::{address, MayHang, SIDE};

/// `app`: where it lies.
pub fn of_program(app: &str) -> Option<String> {
    static PICTURES: MayHang = MayHang::new();
    let app = app.to_string();
    PICTURES.asks(MayHang::PATIENCE, move || drawn(&app)).flatten()
}

/// On any thread: the workspace lets itself be asked from each, and what is drawn on here is of that thread alone.
fn drawn(app: &str) -> Option<String> {
    autoreleasepool(|_| {
        let side = f64::from(SIDE);
        let icon = NSWorkspace::sharedWorkspace().iconForFile(&NSString::from_str(app));
        // SAFETY: no pixels of ours: it makes room for its own, eight bits for each of red, green, blue and how solid.
        let small = unsafe {
            NSBitmapImageRep::initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel(
                NSBitmapImageRep::alloc(),
                std::ptr::null_mut(),
                SIDE as isize,
                SIDE as isize,
                8,
                4,
                true,
                false,
                NSDeviceRGBColorSpace,
                0,
                0,
            )
        }?;
        let on_it = NSGraphicsContext::graphicsContextWithBitmapImageRep(&small)?;
        NSGraphicsContext::saveGraphicsState_class();
        NSGraphicsContext::setCurrentContext(Some(&on_it));
        icon.drawInRect(NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(side, side)));
        NSGraphicsContext::restoreGraphicsState_class();
        // SAFETY: nothing is asked for beyond the kind of file.
        let png =
            unsafe { small.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new()) }?;
        address("png", &png.to_vec())
    })
}
