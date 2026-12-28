import { staticServer } from "./static-server.js";
const [directory = "site", port = "8874"] = process.argv.slice(2);
const server = await staticServer(directory);
server.listen(Number(port), "127.0.0.1", () => {
  console.log(
    "Marina is running at http://127.0.0.1:" + server.address().port + "/",
  );
});
