"""ask.py: only for the rig. A door on 127.0.0.1:9333 through which a page is asked something: WebKit has no such door on a Mac."""
p = "src-tauri/src/lib.rs"; s = open(p).read()
a = "            island::spawn_cursor_poll(handle.clone(), gate.clone());\n"
assert s.count(a) == 1
s = s.replace(a, a + """            {
                let app = handle.clone();
                std::thread::spawn(move || {
                    use std::io::{BufRead, Write};
                    let door = std::net::TcpListener::bind("127.0.0.1:9333").expect("the door");
                    for way in door.incoming().flatten() {
                        let mut line = String::new();
                        let _ = std::io::BufReader::new(&way).read_line(&mut line);
                        let Ok(ask) = serde_json::from_str::<serde_json::Value>(&line) else { continue };
                        let (tell, told) = std::sync::mpsc::channel::<String>();
                        let label = ask["label"].as_str().unwrap_or_default().to_string();
                        let js = ask["js"].as_str().unwrap_or_default().to_string();
                        match app.get_webview_window(&label) {
                            Some(win) => {
                                let _ = win.eval_with_callback(js, move |said| {
                                    let _ = tell.send(said);
                                });
                            }
                            None => drop(tell),
                        }
                        let said = told.recv_timeout(std::time::Duration::from_secs(6)).unwrap_or_else(|_| "no answer".into());
                        let _ = (&way).write_all(said.as_bytes());
                    }
                });
            }
""")
open(p, "w").write(s)
