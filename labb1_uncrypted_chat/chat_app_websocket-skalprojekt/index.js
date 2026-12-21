const http = require("http");
const sh = require("serve-handler");
const ws = require("ws");

let count = 0;
const server = http.createServer((req, res) => {
  return sh(req, res, { public: "public" });
});

const wss = new ws.WebSocketServer({ server });
wss.on("connection", (client) => {
  console.log("Client connected!");
  client.color = getDarkColor(); // En specifik färg för varje användare.

  client.on("message", (json) => {
	console.log("Message: " + json);
    let msg = JSON.parse(json);

    if (msg.hasOwnProperty("username")) {
      if (msg.username.trim().length == 0) {
        client.username = "user_" + ++count; //Tilldelar klienten ett generiskt username (mha en counter) om inget anges
      } else {
        client.username = msg.username;
      }

      broadcast(
        `{"user": "Server", "message":"${client.username} has entered the chat!"}`
      );
    } else {
		//Skriv kod som anger vad som skall göras om vi tar emot ett meddelande som INTE innehåller nyckeln/egenskapen "username".
    const text = String(msg.message).trim();
    
    if (text === "/ping") {
      client.send(
        JSON.stringify({
          user: "Server",
          message: "pong"
        })
      );
    } 
    else if(text.length > 0){
      //Broadcastar bara om meddelandet inte är tomt
      broadcast(
        JSON.stringify({
          user: client.username,
          message: text,
          color: client.color,
        })
      );
    }
    // Om text.length <= 0 händer ingenting, varken broadcasting eller utskrivning av meddelandet.
    }
  });

  client.on("close", () => {
    console.log(
      (Object.is(client.username, undefined) 
      ? "Client" 
      : client.username) + " disconnected.");

      // Broadcastar på servern att en specifik klient har lämnat chatten.
    if (!Object.is(client.username, undefined)) {
      broadcast(
        JSON.stringify({
          user: "Server",
          message: `${client.username} has left the chat!`
        })
      )
    }
  });
});

function broadcast(msg) {
  for (const client of wss.clients) {
    if (client.readyState === ws.OPEN) {
      client.send(msg);
    }
  }
}

function getDarkColor() {
  var color = "#";
  for (var i = 0; i < 6; i++) {
    color += Math.floor(Math.random() * 10);
  }
  return color;
}

server.listen(process.argv[2] || 8080, () => {
  console.log(
    `Server listening on port ${server._connectionKey.split("::::")[1]}...`
  );
});
