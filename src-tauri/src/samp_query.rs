use serde::Serialize;
use std::net::{IpAddr, SocketAddr};
use std::time::{Duration, Instant};
use tokio::net::{lookup_host, UdpSocket};
use tokio::time::timeout;

#[derive(Debug, Clone, Serialize)]
pub struct ServerQueryResult {
    pub online: bool,
    pub passworded: bool,
    pub players: u16,
    pub max_players: u16,
    pub hostname: String,
    pub gamemode: String,
    pub language: String,
    pub ping_ms: u32,
}

impl ServerQueryResult {
    fn offline() -> Self {
        Self {
            online: false,
            passworded: false,
            players: 0,
            max_players: 0,
            hostname: String::new(),
            gamemode: String::new(),
            language: String::new(),
            ping_ms: 0,
        }
    }
}

/// Decodifica texto ASCII / Windows-1252 / Latin-1 típico de servidores SA-MP en español.
fn decode_samp_bytes(bytes: &[u8]) -> String {
    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return utf8.to_string();
    }
    bytes.iter().map(|&b| b as char).collect()
}

fn read_u8(buf: &[u8], cursor: &mut usize) -> Option<u8> {
    let v = *buf.get(*cursor)?;
    *cursor += 1;
    Some(v)
}

fn read_u16_le(buf: &[u8], cursor: &mut usize) -> Option<u16> {
    let slice = buf.get(*cursor..*cursor + 2)?;
    *cursor += 2;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn read_string_u32_le(buf: &[u8], cursor: &mut usize) -> Option<String> {
    let slice = buf.get(*cursor..*cursor + 4)?;
    let len = u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]) as usize;
    *cursor += 4;
    let end = cursor.checked_add(len)?;
    let data = buf.get(*cursor..end)?;
    *cursor = end;
    Some(decode_samp_bytes(data))
}

/// Envía un paquete UDP del protocolo SA-MP Query (opcode 'i') y mide el ping real.
pub async fn query_info(host: &str, port: u16) -> Result<ServerQueryResult, String> {
    let addr_str = format!("{host}:{port}");
    let target: SocketAddr = match timeout(Duration::from_secs(3), lookup_host(&addr_str)).await {
        Ok(Ok(mut addrs)) => match addrs.find(|a| a.is_ipv4()) {
            Some(a) => a,
            None => return Ok(ServerQueryResult::offline()),
        },
        _ => return Ok(ServerQueryResult::offline()),
    };

    let ipv4 = match target.ip() {
        IpAddr::V4(ip) => ip.octets(),
        IpAddr::V6(_) => return Ok(ServerQueryResult::offline()),
    };

    // Formato SA-MP Query: "SAMP" + 4 octetos IP + puerto LE (2 bytes) + 'i'
    let mut packet = [0u8; 11];
    packet[0..4].copy_from_slice(b"SAMP");
    packet[4..8].copy_from_slice(&ipv4);
    packet[8..10].copy_from_slice(&port.to_le_bytes());
    packet[10] = b'i';

    let socket = UdpSocket::bind("0.0.0.0:0")
        .await
        .map_err(|e| format!("Error UDP bind: {e}"))?;

    let started = Instant::now();
    if socket.send_to(&packet, target).await.is_err() {
        return Ok(ServerQueryResult::offline());
    }

    let mut recv_buf = [0u8; 2048];
    let recv_len = match timeout(Duration::from_millis(2500), socket.recv(&mut recv_buf)).await {
        Ok(Ok(n)) => n,
        _ => return Ok(ServerQueryResult::offline()),
    };
    let ping_ms = started.elapsed().as_millis() as u32;

    if recv_len < 16 || &recv_buf[0..4] != b"SAMP" || recv_buf[10] != b'i' {
        return Ok(ServerQueryResult::offline());
    }

    let slice = &recv_buf[..recv_len];
    let mut cursor = 11usize;

    let passworded = read_u8(slice, &mut cursor).unwrap_or(0) != 0;
    let players = match read_u16_le(slice, &mut cursor) {
        Some(v) => v,
        None => return Ok(ServerQueryResult::offline()),
    };
    let max_players = match read_u16_le(slice, &mut cursor) {
        Some(v) => v,
        None => return Ok(ServerQueryResult::offline()),
    };
    let hostname = read_string_u32_le(slice, &mut cursor).unwrap_or_default();
    let gamemode = read_string_u32_le(slice, &mut cursor).unwrap_or_default();
    let language = read_string_u32_le(slice, &mut cursor).unwrap_or_default();

    Ok(ServerQueryResult {
        online: true,
        passworded,
        players,
        max_players,
        hostname,
        gamemode,
        language,
        ping_ms,
    })
}
