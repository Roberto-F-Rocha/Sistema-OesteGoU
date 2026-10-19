const net = require("node:net");
module.exports = async function localMailTest() {
  const messages = [];
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8"); socket.write("220 localhost test SMTP\r\n"); let buffer = ""; let dataMode = false;
    socket.on("data", (chunk) => {
      buffer += chunk;
      while (buffer.length) {
        if (dataMode) { const end = buffer.indexOf("\r\n.\r\n"); if (end < 0) break; messages.push(buffer.slice(0, end)); buffer = buffer.slice(end + 5); dataMode = false; socket.write("250 accepted\r\n"); }
        else { const end = buffer.indexOf("\r\n"); if (end < 0) break; const line = buffer.slice(0, end); buffer = buffer.slice(end + 2); if (/^EHLO|^HELO/.test(line)) socket.write("250-localhost\r\n250 SIZE 100000\r\n"); else if (/^DATA/.test(line)) { dataMode = true; socket.write("354 End with dot\r\n"); } else if (/^QUIT/.test(line)) { socket.end("221 Bye\r\n"); break; } else socket.write("250 OK\r\n"); }
      }
    }); socket.on("error", () => {});
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: server.address().port, messages, close: () => new Promise((resolve) => server.close(resolve)) };
};
