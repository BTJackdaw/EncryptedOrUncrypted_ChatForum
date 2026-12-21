const ws = new WebSocket(`ws://${window.document.location.host}`);

ws.onopen = function () {
  console.log("Websocket connection opened");
};
ws.onclose = function () {
  console.log("Websocket connection closed");
};
ws.onmessage = function (message) {
  const msgDiv = document.createElement("div");
  msgDiv.classList.add("msgCtn");
  
  var json = JSON.parse(message.data);
  console.log(json);

  // Skapar ett strong element för att visa användarnamnet i fetstil.
  const userSpan = document.createElement("strong");
  userSpan.textContent = `${json.user}: `;

  // Ser till att användarnamnet får en färg.
  if (json.color) {
    msgDiv.style.backgroundColor = json.color;
  }

  // Skapar ett span element. Sedan lagrar vi själva text-meddelandet i JSON i textSpan.
  // Gör också att textmeddelandet blir vitt
  const textSpan = document.createElement("span");
  textSpan.textContent = `${json.message} `;

  // Ser till att användarnamnet lagras i msgDiv och att meddelandet läggs till efter användarnamnet.
  msgDiv.appendChild(userSpan);
  msgDiv.appendChild(textSpan);

  document.getElementById("messages").appendChild(msgDiv);
  chat_div.scrollTop = chat_div.scrollHeight;
};

const user_div = document.getElementById("set_username");
const chat_div = document.getElementById("chat");
const userform = document.getElementById("userForm");
const msgform = document.getElementById("msgForm");

userform.addEventListener('submit',(event) => {
  event.preventDefault();
  const username = userform.querySelector("#userinputBox").value;
  let user = new Object();
  user.username = username;
  ws.send(JSON.stringify(user));
  user_div.style.display = "none";
  chat_div.style.display = "flex";
});

// Kod som skickar chattmeddelanden från klienten.
msgform.addEventListener("submit", (event) => {
  event.preventDefault();

  const message = document.getElementById("messageinputBox").value;
  const messageCheck = message.trim();

  // Ser till att inputen från användaren inte är tom. --> skickar inte vidare tomma meddelanden.
  if (!messageCheck) return;

  // Skickar informationen som JSON eftersom det är det formatet servern förväntar sig.
  ws.send(JSON.stringify({
    message: messageCheck 
  }));

  document.getElementById("messageinputBox").value = "";
});
msgform.addEventListener("reset", (event) => {
    ws.close();
});
