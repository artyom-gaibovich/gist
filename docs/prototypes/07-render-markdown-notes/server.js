const files = new Map([
  ["/", "index.html"], ["/reader.css","reader.css"],
  ["/app.js","dist/app.js"], ["/worker.js","dist/worker.js"]
]);
for (const name of ["review.html","review.js"]) files.set("/"+name,name);
for (const layout of "ABC") for (const size of ["800x550","1200x800"]) {
  for (const label of ["normal","outline","pending","boundary","failure"]) {
    const path = "screenshots/" + layout + "-" + size + "-" + label + ".png";
    files.set("/"+path,path);
  }
}
const server = Bun.serve({
  hostname: "127.0.0.1", port: 17007,
  fetch(request) {
    const path = files.get(new URL(request.url).pathname);
    if (!path) return new Response(null, {status:404});
    return new Response(Bun.file(import.meta.dir + "/" + path), {headers:{
      "Content-Security-Policy":"default-src 'self'; connect-src 'none'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      "Cache-Control":"no-store"
    }});
  }
});
console.log("Reader review at " + server.url);
