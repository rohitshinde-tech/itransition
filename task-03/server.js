const http = require('http');

function gcd(a, b) {
    while (b !== 0n) {
        [a, b] = [b, a % b];
    }
    return a;
}

function lcm(x, y) {
    return (x * y) / gcd(x, y);
}

const emailPath = '/rohitshinde1728_gmail_com';

const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method !== 'GET' || url.pathname !== emailPath) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('Not Found');
    }

    const x = url.searchParams.get('x');
    const y = url.searchParams.get('y');

    if (
        x === null || y === null ||
        !/^\d+$/.test(x) || !/^\d+$/.test(y) ||
        BigInt(x) <= 0n || BigInt(y) <= 0n
    ) {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('NaN');
    }

    const result = lcm(BigInt(x), BigInt(y));

    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(result.toString());
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
