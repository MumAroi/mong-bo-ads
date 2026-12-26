import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("./index.html", import.meta.url));
createServer((req, res) => {
  const path = req.url.split("?")[0];
  res.setHeader("Cache-Control", "no-store");
  if (path === "/protection/") {
    res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"});
    res.end(readFileSync(new URL("./protection.html", import.meta.url)));
  } else if (["/login", "/ad-redirect/offer", "/ad-popup/offer"].includes(path)) {
    res.writeHead(200, {"Content-Type": "text/plain"});
    res.end(path);
  } else if (path === "/embedded/") {
    res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"});
    res.end('<iframe title="Video" src="http://127.0.0.1:43871/generic/?label" width="600" height="400"></iframe>');
  } else if (path === "/generic/") {
    res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"});
    res.end(readFileSync(new URL("./generic.html", import.meta.url)));
  } else if (["/generic/vast.xml", "/generic/vmap", "/generic/video.xml"].includes(path)) {
    res.writeHead(200, {"Content-Type": "application/xml"});
    res.end("<test/>");
  } else if (path === "/mong-bo-test/") {
    res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"});
    res.end(page);
  } else if (path === "/mong-bo-test/banner.gif") {
    res.writeHead(200, {"Content-Type": "image/gif"});
    res.end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"));
  } else if (path === "/mong-bo-test/vast.xml" || path === "/mong-bo-test/required.xml") {
    res.writeHead(200, {"Content-Type": "application/xml"});
    res.end(path.endsWith("required.xml") ? "" : "<VAST/>");
  } else {
    res.writeHead(404).end();
  }
}).listen(43871, "127.0.0.1", () => console.log("http://localhost:43871/mong-bo-test/?ads"));
