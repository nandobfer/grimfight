// Only numeric values from nginx. Never enumerate room keys or read signaling payloads.
function render(status, rooms) {
    const values = status.match(/\d+/g)
    if (!values || values.length !== 7) return null
    const active = values[0], accepted = values[1], handled = values[2], requests = values[3]
    const reading = values[4], writing = values[5], waiting = values[6]
    return [
        '# HELP grimfight_nginx_connections Current client connections by state.',
        '# TYPE grimfight_nginx_connections gauge',
        'grimfight_nginx_connections{state="reading"} ' + reading,
        'grimfight_nginx_connections{state="writing"} ' + writing,
        'grimfight_nginx_connections{state="waiting"} ' + waiting,
        '# HELP grimfight_nginx_active_connections All active client connections including idle connections.',
        '# TYPE grimfight_nginx_active_connections gauge',
        'grimfight_nginx_active_connections ' + active,
        '# HELP grimfight_nginx_connections_accepted_total Client connections accepted.',
        '# TYPE grimfight_nginx_connections_accepted_total counter',
        'grimfight_nginx_connections_accepted_total ' + accepted,
        '# HELP grimfight_nginx_connections_handled_total Client connections handled.',
        '# TYPE grimfight_nginx_connections_handled_total counter',
        'grimfight_nginx_connections_handled_total ' + handled,
        '# HELP grimfight_nginx_http_requests_total HTTP requests including scrapes.',
        '# TYPE grimfight_nginx_http_requests_total counter',
        'grimfight_nginx_http_requests_total ' + requests,
        '# HELP grimfight_signaling_rooms Registered Adventure rooms awaiting close or expiry.',
        '# TYPE grimfight_signaling_rooms gauge',
        'grimfight_signaling_rooms ' + rooms,
        '',
    ].join('\n')
}

async function serve(r) {
    const status = await r.subrequest('/_status', { method: 'GET', body: '' })
    const body = status.status === 200 && render(status.responseText, ngx.shared.rooms.size())
    if (!body) return r.return(503)
    r.headersOut['Content-Type'] = 'text/plain; version=0.0.4; charset=utf-8'
    r.return(200, body)
}

export default { serve }
