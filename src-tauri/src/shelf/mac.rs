//! macOS: a dragging session of the island's window, each file under its own icon.

use std::cell::{Cell, RefCell};
use std::path::PathBuf;

use objc2::rc::Retained;
use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, AnyThread, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSDragOperation, NSDraggingContext, NSDraggingFormation, NSDraggingItem, NSDraggingSession, NSDraggingSource,
    NSEvent, NSEventModifierFlags, NSEventType, NSWindow, NSWorkspace,
};
use objc2_foundation::{NSArray, NSPoint, NSRect, NSSize, NSString, NSURL};
use tauri::WebviewWindow;

/// How large an icon under the mouse is, in points.
const ICON: f64 = 48.0;

type Over = Box<dyn FnOnce(bool)>;

define_class!(
    /// Whoever hands something over says what may be done with it, and hears what became of it.
    // SAFETY: NSObject asks nothing of who is made after it, and there is no Drop.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "NobiShelf"]
    #[ivars = Cell<Option<Over>>]
    struct Giver;

    unsafe impl NSObjectProtocol for Giver {}

    unsafe impl NSDraggingSource for Giver {
        #[unsafe(method(draggingSession:sourceOperationMaskForDraggingContext:))]
        fn may(&self, _session: &NSDraggingSession, _to: NSDraggingContext) -> NSDragOperation {
            NSDragOperation::Copy
        }

        #[unsafe(method(draggingSession:endedAtPoint:operation:))]
        fn ended(&self, _session: &NSDraggingSession, _at: NSPoint, done: NSDragOperation) {
            if let Some(over) = self.ivars().take() {
                over(done != NSDragOperation::None);
            }
        }
    }
);

thread_local! {
    /// The one that is asked, for as long as it can be: until the next.
    static GIVER: RefCell<Option<Retained<Giver>>> = const { RefCell::new(None) };
}

/// Returns at once: the drag goes on by itself. Without one, `over` is never called and is let go.
pub fn begin(win: &WebviewWindow, paths: &[PathBuf], over: impl FnOnce(bool) + 'static) {
    let Some(mtm) = MainThreadMarker::new() else { return };
    let Ok(window) = win.ns_window() else { return };
    // SAFETY: Tauri's own window, alive while it lends it, on the main thread.
    let Some(window) = (unsafe { window.cast::<NSWindow>().as_ref() }) else { return };
    // Let go again already: a session that begins now would hang on the mouse until the next click.
    if NSEvent::pressedMouseButtons() & 1 == 0 {
        return;
    }
    let at = window.mouseLocationOutsideOfEventStream();
    let event = |what| {
        NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
        what, at, NSEventModifierFlags::empty(), 0.0, window.windowNumber(), None, 0, 1, 1.0,
    )
    };
    let (Some(view), Some(drags)) = (window.contentView(), event(NSEventType::LeftMouseDragged)) else { return };
    let place = NSRect::new(NSPoint::new(at.x - ICON / 2.0, at.y - ICON / 2.0), NSSize::new(ICON, ICON));
    let item = |path: &PathBuf| {
        let path = NSString::from_str(&path.to_string_lossy());
        let url = NSURL::fileURLWithPath(&path);
        let item = NSDraggingItem::initWithPasteboardWriter(NSDraggingItem::alloc(), ProtocolObject::from_ref(&*url));
        let icon = NSWorkspace::sharedWorkspace().iconForFile(&path);
        // SAFETY: an image is one of the things that can be shown there.
        unsafe { item.setDraggingFrame_contents(place, Some(&icon)) };
        item
    };
    let items: Vec<_> = paths.iter().map(item).collect();
    let giver = Giver::alloc(mtm).set_ivars(Cell::new(Some(Box::new(over) as Over)));
    // SAFETY: NSObject's own `init`.
    let giver: Retained<Giver> = unsafe { msg_send![super(giver), init] };
    let session = view.beginDraggingSessionWithItems_event_source(
        &NSArray::from_retained_slice(&items),
        &drags,
        ProtocolObject::from_ref(&*giver),
    );
    session.setDraggingFormation(NSDraggingFormation::Pile);
    GIVER.set(Some(giver));
    // The page saw the button go down, and the mouse is the drag's from now on: unless it hears that it was let
    // go it takes the next click for the end of this one.
    if let (Some(page), Some(up)) = (view.hitTest(at), event(NSEventType::LeftMouseUp)) {
        page.mouseUp(&up);
    }
}
