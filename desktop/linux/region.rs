use crate::Layout;
use gtk::{cairo, prelude::*};
use std::sync::Mutex;
use tauri::Window;

// Clicks outside the region go to the application below. Without a compositor
// the window cannot be transparent, so the same region also cuts its shape.
fn apply(window: &Window, region: Option<&cairo::Region>) -> tauri::Result<()> {
    let window = window.gtk_window()?;
    window.input_shape_combine_region(region);
    let composited = WidgetExt::screen(&window).is_some_and(|s| s.is_composited());
    window.shape_combine_region(region.filter(|_| !composited));
    Ok(())
}

pub fn reset(window: &Window) -> tauri::Result<()> {
    apply(window, None)
}

// The page sends physical pixels, with messages clipped to the feed. GDK
// expects logical ones. Round outwards so that no edge loses its clicks.
fn logical(area: [i32; 7], scale: i32) -> Option<cairo::RectangleInt> {
    let [left, top, right, bottom, _, start, end] = area;
    let (top, bottom) = (top.max(start), bottom.min(end));
    let near = |v: i32| v.div_euclid(scale);
    let far = |v: i32| -(-v).div_euclid(scale);
    let (x, y) = (near(left), near(top));
    let (width, height) = (far(right) - x, far(bottom) - y);
    (width > 0 && height > 0).then(|| cairo::RectangleInt::new(x, y, width, height))
}

// Synchronous commands run on the main thread, where GTK must be used.
#[tauri::command]
pub fn chat_region(
    window: Window,
    state: tauri::State<Mutex<Layout>>,
    areas: Vec<[i32; 7]>,
) -> Result<(), ()> {
    if state.lock().unwrap().full.is_none() || areas.is_empty() {
        return Ok(());
    }
    let scale = window.gtk_window().map_err(|_| ())?.scale_factor().max(1);
    let region = cairo::Region::create();
    for area in areas {
        if let Some(part) = logical(area, scale) {
            region.union_rectangle(&part).map_err(|_| ())?;
        }
    }
    apply(&window, Some(&region)).map_err(|_| ())
}

#[test]
fn clips_messages_and_converts_to_logical_pixels() {
    let read = |r: cairo::RectangleInt| (r.x(), r.y(), r.width(), r.height());
    let part = |area, scale| logical(area, scale).map(read);
    assert_eq!(part([4, 10, 104, 50, 8, 0, 200], 1), Some((4, 10, 100, 40)));
    assert_eq!(part([4, 10, 104, 50, 8, 30, 200], 1), Some((4, 30, 100, 20)));
    assert_eq!(part([5, 11, 105, 51, 8, 0, 200], 2), Some((2, 5, 51, 21)));
    assert_eq!(part([4, 10, 104, 50, 8, 60, 200], 1), None);
}
