//! The island's system card: processor, memory and graphics load, and how much of it
//! is whose: what each session's agent and everything it started use.
//!
//! Read only while the card is on screen (the front end asks every two seconds
//! while it shows the card, never while the island is hidden). CPU and memory
//! come from `sysinfo`, and on macOS the GPU, too; elsewhere that is what the OS
//! offers without a driver SDK: the "GPU Engine" performance counters on Windows,
//! and the amdgpu sysfs file or `nvidia-smi` on Linux.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};
use sysinfo::{CpuRefreshKind, MemoryRefreshKind, Pid, ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    /// Whole-machine processor load, 0–100.
    cpu: f32,
    cores: usize,
    cpu_name: String,
    mem_used: u64,
    mem_total: u64,
    /// Graphics load, 0–100, when the OS says.
    gpu: Option<f32>,
    /// What each session that was asked about uses.
    agents: Vec<Share>,
}

/// A session, and the process its agent is.
#[derive(Deserialize, Debug)]
pub struct Agent {
    id: String,
    pid: u32,
}

/// What an agent and everything it started use, together.
#[derive(Serialize, Debug, PartialEq)]
pub struct Share {
    id: String,
    /// Of the whole machine's processors, 0–100, as `Stats::cpu` is.
    cpu: f32,
    memory: u64,
    /// The program among them that works most, where one does.
    busiest: String,
}

/// More sessions than the card has room for, and than anybody runs.
const MOST_AGENTS: usize = 24;
/// From here on a program counts as working, percent of one processor.
const WORKS: f32 = 3.0;

/// One process as `share_out` needs it.
struct Running {
    pid: u32,
    parent: Option<u32>,
    name: String,
    /// Percent of one processor.
    cpu: f32,
    memory: u64,
}

/// Adds up each agent's processes. One that another of the agents was started from
/// (a session inside a session) counts for the inner one only.
fn share_out(agents: &[Agent], running: &[Running], cores: usize) -> Vec<Share> {
    let mut children: HashMap<u32, Vec<&Running>> = HashMap::new();
    let mut by_pid: HashMap<u32, &Running> = HashMap::new();
    for process in running {
        by_pid.insert(process.pid, process);
        if let Some(parent) = process.parent {
            children.entry(parent).or_default().push(process);
        }
    }
    let roots: HashSet<u32> = agents.iter().map(|a| a.pid).collect();
    agents
        .iter()
        .filter_map(|agent| {
            let mut share = Share { id: agent.id.clone(), cpu: 0.0, memory: 0, busiest: String::new() };
            let (mut most, mut seen) = (WORKS, HashSet::new());
            let mut open = vec![*by_pid.get(&agent.pid)?];
            while let Some(process) = open.pop() {
                if !seen.insert(process.pid) {
                    continue;
                }
                share.cpu += process.cpu;
                share.memory += process.memory;
                if process.cpu > most && process.pid != agent.pid {
                    most = process.cpu;
                    share.busiest = process.name.clone();
                }
                let below = children.get(&process.pid).into_iter().flatten();
                open.extend(below.filter(|child| !roots.contains(&child.pid)));
            }
            share.cpu = (share.cpu / cores.max(1) as f32).clamp(0.0, 100.0);
            Some(share)
        })
        .collect()
}

fn system() -> &'static Mutex<Option<System>> {
    static SYS: OnceLock<Mutex<Option<System>>> = OnceLock::new();
    SYS.get_or_init(|| {
        let wanted = RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::nothing().with_usage())
            .with_memory(MemoryRefreshKind::nothing().with_ram());
        Mutex::new(System::new_with_specifics(wanted).ok())
    })
}

pub fn read(agents: &[Agent]) -> Stats {
    let (cpu, cores, cpu_name, mem_used, mem_total, shares) = {
        let Ok(mut guard) = system().lock() else { return Stats::default() };
        let Some(sys) = guard.as_mut() else { return Stats::default() };
        // CPU load is the difference since the last refresh, so the first
        // reading after start is 0 and the next one is right.
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let name = sys.cpus().first().map(|c| c.brand().trim().to_string()).unwrap_or_default();
        let cores = sys.cpus().len();
        let mut shares = Vec::new();
        if !agents.is_empty() {
            // Without its threads: Linux would list each as a process with all of the memory.
            let wanted = ProcessRefreshKind::nothing().with_cpu().with_memory().without_tasks();
            sys.refresh_processes_specifics(ProcessesToUpdate::All, true, wanted);
            let running: Vec<Running> = sys
                .processes()
                .iter()
                .map(|(pid, p)| Running {
                    pid: pid.as_u32(),
                    parent: p.parent().map(Pid::as_u32),
                    name: p.name().to_string_lossy().trim_end_matches(".exe").to_string(),
                    cpu: p.cpu_usage(),
                    memory: p.memory(),
                })
                .collect();
            shares = share_out(agents, &running, cores);
        }
        (sys.global_cpu_usage(), cores, name, sys.used_memory(), sys.total_memory(), shares)
    };
    Stats {
        cpu: cpu.clamp(0.0, 100.0),
        cores,
        cpu_name,
        mem_used,
        mem_total,
        gpu: gpu().map(|g| g.clamp(0.0, 100.0)),
        agents: shares,
    }
}

#[tauri::command]
pub async fn island_stats(agents: Option<Vec<Agent>>) -> Stats {
    let mut agents = agents.unwrap_or_default();
    agents.truncate(MOST_AGENTS);
    tauri::async_runtime::spawn_blocking(move || read(&agents)).await.unwrap_or_default()
}

// ── GPU ──────────────────────────────────────────────────────────────────────

/// The load of the engine that has most to do, as the Task Manager shows it. A graphics card has
/// several engines (3D, compute, video …), and a counter for each process on each of them, named
/// "pid_1234_luid_0x0_0xD3B5_phys_0_eng_0_engtype_3D". A model that computes and a film that is
/// decoded never touch the 3D one.
#[cfg(any(windows, test))]
fn busiest_engine(counters: impl Iterator<Item = (String, f64)>) -> f64 {
    let mut engines: HashMap<String, f64> = HashMap::new();
    for (name, load) in counters.filter(|(_, load)| load.is_finite() && *load > 0.0) {
        let engine = name.split_once("_luid_").map_or(name.as_str(), |(_, engine)| engine);
        *engines.entry(engine.to_string()).or_default() += load;
    }
    engines.into_values().fold(0.0, f64::max)
}

#[cfg(windows)]
fn gpu() -> Option<f32> {
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW,
        PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA,
    };

    /// The query lives as long as the app: a rate needs two samples.
    struct Pdh {
        query: PDH_HQUERY,
        counter: PDH_HCOUNTER,
    }
    // SAFETY: PDH handles may be used from any thread; the mutex serialises use.
    unsafe impl Send for Pdh {}

    static PDH: OnceLock<Option<Mutex<Pdh>>> = OnceLock::new();
    let pdh = PDH.get_or_init(|| unsafe {
        let mut query = PDH_HQUERY::default();
        if PdhOpenQueryW(PCWSTR::null(), 0, &mut query) != 0 {
            return None;
        }
        let mut counter = PDH_HCOUNTER::default();
        if PdhAddEnglishCounterW(query, w!("\\GPU Engine(*)\\Utilization Percentage"), 0, &mut counter) != 0 {
            return None;
        }
        let _ = PdhCollectQueryData(query);
        Some(Mutex::new(Pdh { query, counter }))
    });
    let pdh = pdh.as_ref()?.lock().ok()?;
    unsafe {
        if PdhCollectQueryData(pdh.query) != 0 {
            return None;
        }
        let mut size = 0u32;
        let mut count = 0u32;
        if PdhGetFormattedCounterArrayW(pdh.counter, PDH_FMT_DOUBLE, &mut size, &mut count, None) != PDH_MORE_DATA
            || size == 0
        {
            return None;
        }
        // The buffer holds the items followed by their instance names; u64
        // keeps it aligned for the doubles inside.
        let mut buf = vec![0u64; (size as usize).div_ceil(8)];
        let items = buf.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W;
        if PdhGetFormattedCounterArrayW(pdh.counter, PDH_FMT_DOUBLE, &mut size, &mut count, Some(items)) != 0 {
            return None;
        }
        let counters = (0..count as usize).map(|i| {
            let item = &*items.add(i);
            (item.szName.to_string().unwrap_or_default(), item.FmtValue.Anonymous.doubleValue)
        });
        Some(busiest_engine(counters).min(100.0) as f32)
    }
}

#[cfg(target_os = "macos")]
fn gpu() -> Option<f32> {
    // "Device Utilization %" from the graphics driver's statistics; of two chips, the busier one's.
    let gpus = sysinfo::Gpus::new_with_refreshed_list().ok()?;
    gpus.iter().filter_map(|gpu| gpu.usage()).reduce(f32::max)
}

/// How long nvidia-smi may take to report the graphics load. It needs a second or two when
/// the driver is not kept loaded; one that hangs is stopped, so the card's two-second poll
/// cannot pile them up.
#[cfg(target_os = "linux")]
const GPU_PROGRAM_LIMIT: std::time::Duration = std::time::Duration::from_secs(3);

#[cfg(target_os = "linux")]
fn gpu() -> Option<f32> {
    // amdgpu (and some Intel drivers) publish the load as a plain number.
    if let Ok(dir) = std::fs::read_dir("/sys/class/drm") {
        let mut best: Option<f32> = None;
        for entry in dir.flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if !name.starts_with("card") || name.contains('-') {
                continue;
            }
            if let Ok(v) = std::fs::read_to_string(entry.path().join("device/gpu_busy_percent")) {
                if let Ok(v) = v.trim().parse::<f32>() {
                    best = Some(best.map_or(v, |b| b.max(v)));
                }
            }
        }
        if best.is_some() {
            return best;
        }
    }
    nvidia_smi()
}

#[cfg(target_os = "linux")]
fn nvidia_smi() -> Option<f32> {
    // Looked for once: most machines have no NVIDIA card.
    static PRESENT: OnceLock<bool> = OnceLock::new();
    let present = *PRESENT.get_or_init(|| {
        std::env::var_os("PATH")
            .map(|p| std::env::split_paths(&p).any(|d| d.join("nvidia-smi").is_file()))
            .unwrap_or(false)
    });
    if !present {
        return None;
    }
    let mut smi = crate::sys::command("nvidia-smi");
    smi.args(["--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"]);
    let out = super::output_within(smi, GPU_PROGRAM_LIMIT)?;
    String::from_utf8_lossy(&out.stdout).lines().filter_map(|l| l.trim().parse::<f32>().ok()).reduce(f32::max)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn agent(id: &str, pid: u32) -> Agent {
        Agent { id: id.into(), pid }
    }

    #[test]
    fn an_agent_uses_what_everything_it_started_uses() {
        let p = |pid, parent, name: &str, cpu, memory| Running { pid, parent, name: name.into(), cpu, memory };
        let running = [
            p(10, Some(1), "claude", 20.0, 300),
            p(11, Some(10), "sh", 0.0, 5),
            p(12, Some(11), "vitest", 180.0, 900),
            p(13, Some(11), "node", 40.0, 100),
            p(20, Some(12), "claude", 8.0, 200),
            p(21, Some(20), "rg", 2.0, 10),
            p(30, Some(1), "Xorg", 90.0, 700),
            // A number used again: its parent is its own child.
            p(40, Some(41), "a", 1.0, 1),
            p(41, Some(40), "b", 1.0, 1),
        ];
        let shares =
            share_out(&[agent("outer", 10), agent("inner", 20), agent("gone", 99), agent("odd", 40)], &running, 4);
        let told: Vec<_> = shares.iter().map(|s| (s.id.as_str(), s.cpu, s.memory, s.busiest.as_str())).collect();
        assert_eq!(told, [("outer", 60.0, 1305, "vitest"), ("inner", 2.5, 210, ""), ("odd", 0.5, 2, "")]);
    }

    #[test]
    fn it_finds_this_process_among_the_running_ones() {
        let me = [agent("me", std::process::id())];
        let s = read(&me);
        assert_eq!(s.agents.len(), 1);
        assert!(s.agents[0].memory > 0);
        assert!(read(&[]).agents.is_empty());
    }

    #[test]
    fn reads_the_machine() {
        let _ = read(&[]);
        std::thread::sleep(std::time::Duration::from_millis(250));
        let s = read(&[]);
        assert!(s.mem_total > 0 && s.mem_used <= s.mem_total);
        assert!(s.cores > 0);
        assert!((0.0..=100.0).contains(&s.cpu));
    }

    #[test]
    fn the_graphics_load_is_that_of_the_busiest_engine() {
        let on = |pid: u32, engine: u32, kind: &str, load: f64| {
            (format!("pid_{pid}_luid_0x00000000_0x0000D3B5_phys_0_eng_{engine}_engtype_{kind}"), load)
        };
        let desktop = [on(8, 0, "3D", 3.0), on(9, 0, "3D", 2.5), on(9, 5, "VideoDecode", 0.0)];
        assert_eq!(busiest_engine(desktop.into_iter()), 5.5, "one engine, shared by two programs");
        let model = [on(8, 0, "3D", 3.0), on(77, 1, "Compute_0", 96.0), on(8, 9, "Copy", f64::NAN)];
        assert_eq!(busiest_engine(model.into_iter()), 96.0, "a model of the user's own computes");
        // Two cards with an engine of the same number each.
        let other = "pid_5_luid_0x00000000_0x0001F00D_phys_0_eng_0_engtype_3D".to_string();
        assert_eq!(busiest_engine([on(8, 0, "3D", 60.0), (other, 70.0)].into_iter()), 70.0);
        assert_eq!(busiest_engine(std::iter::empty()), 0.0);
    }
}
