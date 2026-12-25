//! On which ports a program waits to be called, so that what an agent left running can be opened: the reading of what
//! each system says of its sockets, apart from the asking (`here::ports`), so that all three can be tested anywhere.
//!
//! Only what `localhost` leads to counts. A server that listens at one address of the network alone can't be opened by
//! that name, and what listens inside a sandbox of its own isn't on this computer's ports at all.

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

/// Whether `localhost` leads to what listens at this address.
fn is_reached(address: IpAddr) -> bool {
    let address = address.to_canonical();
    address.is_unspecified() || address == Ipv4Addr::LOCALHOST || address == Ipv6Addr::LOCALHOST
}

/// Linux: the sockets that listen, by their number and port, out of `/proc/net/tcp` or `tcp6`. An address stands
/// there as the words of memory it is, each written backwards on every computer Nobi runs on.
#[cfg(any(target_os = "linux", test))]
pub fn in_proc_net(text: &str) -> Vec<(u64, u16)> {
    const LISTENS: &str = "0A";
    let read = |line: &str| {
        let mut fields = line.split_whitespace().skip(1);
        let (address, port) = fields.next()?.split_once(':')?;
        let state = fields.nth(1)?;
        let socket = fields.nth(5)?.parse().ok()?;
        let word = |at: usize| Some(u32::from_str_radix(address.get(at * 8..at * 8 + 8)?, 16).ok()?.to_le_bytes());
        let address: IpAddr = match address.len() {
            8 => Ipv4Addr::from(word(0)?).into(),
            32 => {
                let words = [word(0)?, word(1)?, word(2)?, word(3)?];
                Ipv6Addr::from(<[u8; 16]>::try_from(words.concat()).ok()?).into()
            }
            _ => return None,
        };
        (state == LISTENS && is_reached(address)).then_some((socket, u16::from_str_radix(port, 16).ok()?))
    };
    text.lines().skip(1).filter_map(read).collect()
}

/// macOS: the port of a socket that listens, out of what `proc_pidfdinfo` fills in for one (`struct socket_fdinfo` in
/// Apple's sys/proc_info.h). The places are those of that header, on both kinds of processor.
#[cfg(any(target_os = "macos", test))]
pub fn in_socket_info(info: &[u8]) -> Option<u16> {
    /// `psi.soi_kind`, and what it says of a TCP socket.
    const KIND: usize = 256;
    const TCP: u32 = 2;
    /// Of `psi.soi_proto.pri_tcp`: the port in the network's order, the kind of address, the address, the state.
    const PORT: usize = 268;
    const VERSION: usize = 288;
    const ADDRESS: usize = 312;
    const STATE: usize = 344;
    const LISTENS: u32 = 1;
    let number = |at: usize| Some(u32::from_ne_bytes(info.get(at..at + 4)?.try_into().ok()?));
    if info.len() != SOCKET_INFO || number(KIND)? != TCP || number(STATE)? != LISTENS {
        return None;
    }
    let address: [u8; 16] = info[ADDRESS..ADDRESS + 16].try_into().ok()?;
    // An old address stands at the end of the room for a new one. One that listens for both has the new one's.
    let address: IpAddr = if info[VERSION] & 2 == 0 {
        Ipv4Addr::from(<[u8; 4]>::try_from(&address[12..]).ok()?).into()
    } else {
        Ipv6Addr::from(address).into()
    };
    is_reached(address).then(|| u16::from_be_bytes([info[PORT], info[PORT + 1]]))
}

/// How long that is.
#[cfg(any(target_os = "macos", test))]
pub const SOCKET_INFO: usize = 792;

/// Windows: the rows of the table that `GetExtendedTcpTable` fills in for those who listen, by process and port. It
/// begins with their number; `address`: how long an address is in a row, 4 or 16.
#[cfg(any(windows, test))]
pub fn in_tcp_table(table: &[u8], address: usize) -> Vec<(u32, u16)> {
    let number = |at: usize| Some(u32::from_le_bytes(table.get(at..at + 4)?.try_into().ok()?));
    // Old: state, address, port, theirs twice, process. New: address and its scope, port, theirs three times, state,
    // process. A port is in the network's order, in the first two bytes of its four.
    let (from, port, owner, row) = if address == 4 { (4, 8, 20, 24) } else { (0, 20, 52, 56) };
    let read = |at: usize| {
        let its = table.get(at..at + row)?;
        let address: IpAddr = if address == 4 {
            Ipv4Addr::from(<[u8; 4]>::try_from(&its[from..from + 4]).ok()?).into()
        } else {
            Ipv6Addr::from(<[u8; 16]>::try_from(&its[from..from + 16]).ok()?).into()
        };
        is_reached(address).then_some((number(at + owner)?, u16::from_be_bytes([its[port], its[port + 1]])))
    };
    let rows = number(0).unwrap_or_default() as usize;
    (0..rows).map_while(|n| Some(4 + n * row).filter(|at| at + row <= table.len())).filter_map(read).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn linux_says_who_listens_in_a_table() {
        let table = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000:1FBB 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 2782229 1 000000005e2bb8db 100 0 0 10 0
   1: 0100007F:AED1 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 1142 2 00000000082fdda5 100 0 0 10 0
   2: 0A00A8C0:0050 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 77 1 00000000082fdda5 100 0 0 10 0
   3: 0100007F:AED1 0100007F:C350 01 00000000:00000000 00:00000000 00000000     0        0 1143 1 0000000000000000 20 4 30 10 -1
   4: nonsense
";
        assert_eq!(in_proc_net(table), [(2782229, 8123), (1142, 44753)], "one of the network's, and a call that is on");
        let six = "  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000000000000000000000000000:14E9 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 41 1 0 100 0 0 10 0
   1: 00000000000000000000000001000000:1435 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 42 1 0 100 0 0 10 0
   2: 0000000000000000FFFF00000100007F:0BB8 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 43 1 0 100 0 0 10 0
   3: 000080FE00000000FF565002B2D3FFFE:0BB9 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 44 1 0 100 0 0 10 0
";
        assert_eq!(in_proc_net(six), [(41, 5353), (42, 5173), (43, 3000)]);
        assert!(in_proc_net("").is_empty() && in_proc_net("one line\n0: x\n").is_empty());
    }

    /// A socket of macOS's as its system tells of it.
    fn socket(kind: u32, state: u32, version: u8, address: [u8; 16], port: u16) -> Vec<u8> {
        let mut info = vec![0u8; SOCKET_INFO];
        info[256..260].copy_from_slice(&kind.to_ne_bytes());
        info[268..270].copy_from_slice(&port.to_be_bytes());
        info[288] = version;
        info[312..328].copy_from_slice(&address);
        info[344..348].copy_from_slice(&state.to_ne_bytes());
        info
    }

    #[test]
    fn macos_says_it_of_each_socket() {
        let old = |last: [u8; 4]| Ipv4Addr::from(last).to_ipv6_compatible().octets();
        assert_eq!(in_socket_info(&socket(2, 1, 1, old([127, 0, 0, 1]), 8123)), Some(8123));
        assert_eq!(in_socket_info(&socket(2, 1, 1, old([0, 0, 0, 0]), 3000)), Some(3000));
        assert_eq!(in_socket_info(&socket(2, 1, 1, old([192, 168, 0, 10]), 80)), None, "at an address of the network");
        assert_eq!(in_socket_info(&socket(2, 1, 2, Ipv6Addr::LOCALHOST.octets(), 5173)), Some(5173));
        assert_eq!(in_socket_info(&socket(2, 1, 3, [0; 16], 5353)), Some(5353), "for both kinds of address");
        assert_eq!(in_socket_info(&socket(2, 4, 1, old([127, 0, 0, 1]), 8123)), None, "a call that is on");
        assert_eq!(in_socket_info(&socket(1, 1, 1, old([127, 0, 0, 1]), 8123)), None, "not one of TCP's");
        assert_eq!(in_socket_info(&socket(2, 1, 1, old([127, 0, 0, 1]), 8123)[..700]), None, "cut short");
    }

    #[test]
    fn windows_says_it_in_a_table_of_its_own() {
        let four = |address: [u8; 4], port: u16, pid: u32| {
            let mut row = 2u32.to_le_bytes().to_vec();
            row.extend(address);
            row.extend(port.to_be_bytes().iter().chain(&[0, 0]));
            row.extend([0; 8]);
            row.extend(pid.to_le_bytes());
            row
        };
        let mut table = 3u32.to_le_bytes().to_vec();
        for row in [four([0, 0, 0, 0], 8123, 4242), four([127, 0, 0, 1], 5432, 77), four([10, 0, 0, 4], 445, 4)] {
            table.extend(row);
        }
        assert_eq!(in_tcp_table(&table, 4), [(4242, 8123), (77, 5432)]);
        assert_eq!(in_tcp_table(&table[..table.len() - 30], 4), [(4242, 8123)], "never past its end");
        assert!(in_tcp_table(&[], 4).is_empty());
        let mut six = 1u32.to_le_bytes().to_vec();
        six.extend(Ipv6Addr::LOCALHOST.octets());
        six.extend([0; 4]);
        six.extend(5173u16.to_be_bytes().iter().chain(&[0, 0]));
        six.extend([0; 24]);
        six.extend(2u32.to_le_bytes());
        six.extend(4243u32.to_le_bytes());
        assert_eq!(in_tcp_table(&six, 16), [(4243, 5173)]);
    }
}
