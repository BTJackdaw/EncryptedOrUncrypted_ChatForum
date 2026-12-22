let publicKeysByUser = {}; // Mappning av användarnamn och public keys.
let selectedPrivateKey = "";
let socket = null;
const sentMessages = new Map();

// ----- HJÄLPFUNKTIONER -----

// Skriver ut chattbubblor i #messages med en bakgrundsfärg.
function appendMessage(sender, text, color) {
  const $msg = $("<div>").addClass("msgCtn");
  if (color) $msg.css("background-color", color);

  $msg.append($("<strong>").text(`${sender}: `), $("<span>").text(text));
  $("#messages").append($msg);
  $("#chat").scrollTop($("#chat")[0].scrollHeight);
}

// Check att den privata nyckeln har korrekt format.
function isValidPrivateKey(privateKey){
  
  try {
    // En konstant som visar rätt RSA format.
    // Tillåter blankslag i slutet.
    const privateKeyPattern =
    /^\s*-----BEGIN (?:RSA )?PRIVATE KEY-----\s*([A-Za-z0-9+/=\r\n]+)\s*-----END (?:RSA )?PRIVATE KEY-----\s*$/;

    if(!privateKeyPattern.test(privateKey)) {
      return false;
    }

    const crypt = new JSEncrypt();
    crypt.setKey(privateKey);
    const key = crypt.getKey();
    // Kontrollerar att key finns och att d egenskapen finns i key.
    return Boolean(key && key.d); 
  } catch (error) {
    return false;
  }
}

// Checkar om den privata och publika nyckeln hör ihop genom att:
// Testa att kryptera en sträng, med den publica nyckeln.
// Om det krypterade meddelandet kan dekrypteras av
// den privata nyckeln, returneras true (det är rätt private key);
 function keyMatchesUser(privatekey, publickey) {
  const testText = "testing-" + Math.random();
  
  const encryptor = new JSEncrypt();
  encryptor.setKey(publickey);
  const encrypted = encryptor.encrypt(testText);

  const decryptor = new JSEncrypt();
  decryptor.setKey(privatekey);
  return decryptor.decrypt(encrypted) === testText;
 }

// ------ KRYPTERING OCH DEKRYPTERING------

// Försöker kryptera ett meddelande med en mottagares publika nyckel.
function encryptMessage(text, recipient) {
  const crypt = new JSEncrypt();
  crypt.setKey(publicKeysByUser[recipient]);
  return crypt.encrypt(text);
}

// Försöker decryptera ett krypterat meddelande med sessionens privata nyckel.
function decryptMessage(encryptedMsg) {
  try{
    if(selectedPrivateKey) {
      const crypt = new JSEncrypt();
      crypt.setKey(selectedPrivateKey);
      const result = crypt.decrypt(encryptedMsg);

      if (typeof result === "string") return result;
    }
  } catch (error) {
    // Fel hanteras av error-loggen och return null...
  }
  console.error("Something went wrong, test again or check the given key");
  return null;

}

// ------ SELECT-LISTA/ HÄMTA PUBLIKA NYCKLAR ------

// Hämtar publika nycklar från API:et, och fyller sedan mottagar listan (select listan)
function loadPublicKeys() {
  $("#keyApiStatus").text("Loading public keys...");
  const $select = $("#selectRecipient");

// Nollställer mottagarlistan, så att den inte dupplicerar sig vid uppdatering av mottagare.
function reset() {
  publicKeysByUser = {};
  $select.empty().append('<option value="" disabled selected> Choose recipient:</option>');
}

  $.get("http://localhost:8888/api/pubkeys")
  // När APIn är nåbar,sparas nycklarna och användarna, som läggs till i selectlistan.
    .done(function (rows) {
      reset();

      rows.forEach(function (item) {
        if(!item || !item.user || !item.pubkey) return; //Dubbelt skydd ifall i klienten, ifall username, eller key formaterats felaktigt.
        publicKeysByUser[item.user] = item.pubkey;
        $select.append($("<option>").val(item.user).text(item.user));
      });

      const count = Object.keys(publicKeysByUser).length;
      $("#keyApiStatus").text(count ? `Loaded ${count} public keys` : "No public keys in the repository");

    })
    .fail(function(){
      reset();
      $("#keyApiStatus").text("The public key repository is unavailable. Check that it's still running");
    });
}

// ----- WEBSOCKET ANSLUTNING -----

// Tolkar inkommande WebSocket meddelanden, till JSON.
function handleMessage(event) {
  const data = JSON.parse(event.data);
  const message = String(data.message || "");

  if(data.user === "Server") {
    appendMessage(data.user, message, data.color);
    return;
  }

  // Om meddelandet inte är krypterat skrivs det ut direkt.
  if(!message.startsWith("Encrypted:")) {
    appendMessage(data.user, message, data.color);
    return;
  }

// Visar krypterade meddelanden som klienten själv har skickat.
    const yourEncryptedMsg = sentMessages.get(message);
    if(yourEncryptedMsg) {
      appendMessage(`${data.user}, (encrypted to ${yourEncryptedMsg.recipient})`, yourEncryptedMsg.text, data.color);
      return;
    }

    // Tar bort "Encrypted:" markeringen innan meddelandet skrivs ut.
    const decrypted = decryptMessage(message.slice(10)); 
    if(decrypted !==null) {
      appendMessage(data.user, decrypted, data.color);
    }
  }

  // Öppnar en WebSocket anslutning, regristrerar också användarnamn och aktiverar eventlyssnare.
function connectWebSocket(username) {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${location.host}`);
  socket.addEventListener("open", () => socket.send(JSON.stringify({username})));
  socket.addEventListener("message", handleMessage);
  }

 // ----- INITIERING -----

// Lyssnar efter att sidan laddat klart --> uppdaterar sedan publikanycklar/användare.
$(function () {

  // Visar alternativen av mottagare för krypterade meddelanden.
  // Visas endast när kryssrutan är ifylld.
  function updateEncryptUI() {
    const on = $("#encryptCheckbox").is(":checked");
    $(".recipient-bar").css("display", on ? "flex" : "none");
    $("#keyApiStatus").toggle(on);
  }

  loadPublicKeys();
  updateEncryptUI();
  $("#refreshKeysBtn").on("click", loadPublicKeys); // Läser om användarna i databasen och skriver ut dem i listan.
  $("#encryptCheckbox").on("change", updateEncryptUI); // Växlar krypteringsläget (krypterat eller okrypterade meddelanden).
  
  // Validerar användare, privat nyckel mot API:et innan chatten startar.
  $("#userForm").on("submit", function (e) {
    e.preventDefault();

    const username = $("#userinputBox").val().trim();
    const key = $("#privateKeyInput").val().trim();

    if(!username || !key) {
      $("#keySessionStatus").text("Please enter a username and a designated private key");
      return;
    }

    if(!isValidPrivateKey(key)) {
      $("#keySessionStatus").text("Given private key is not valid.");
      return;
    }

    // Check som kollar att privatekeyn tillhör det angivna användarkontot.
    // Om private keyn matchar --> Användaren kopplas till chattforumet.
    // Om keyn inte matchar --> förblir användaren i "registrerings fönstret".
      $.get("http://localhost:8888/api/pubkeys/" + encodeURIComponent(username))
      .done(function (row) {

        if(!keyMatchesUser(key, row.pubkey)) {
          $("#keySessionStatus").text("Private key does not match " + username + ".");
          return;
        }
        joinChat(username, key);
      })
      .fail(function (xhr) {
        $("#keySessionStatus").text(
          xhr.status === 404
          ? "That username is not a registerd user."
          : "Could not reach the public key repository."
        )
      })

// Sparar den privata nyckeln i minnet, ansluter till WebSocket och förflyttar
// användaren till chatten, från registreringssidan.
    function joinChat(username, key) {
    selectedPrivateKey = key;
    $("#privateKeyInput").val("");
    connectWebSocket(username);
    $("#set_username").hide();
    $("#chat").css("display", "flex");
    }
  });

  // Skickar meddelanden i klartext eller krypterat med "Encrypted:"-prefix.
$("#msgForm").on("submit", function (e) {
  e.preventDefault();

  const text = $("#messageinputBox").val().trim();
  if (!text) return; // Hindrar tomma meddelanden.

  // Hindrar utcheckade användare från att skicka meddelanden.
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    appendMessage("System", "Not connected. Reload the page to join again.");
    return;
  }

  let message = text; // Okrypterat om kryssrutan inte är ifylld.

  if ($("#encryptCheckbox").is(":checked")) {
    const recipient = $("#selectRecipient").val();

    if (!recipient) {
      appendMessage("System", "Choose a recipient first.");
      return;
    }

    message = encryptMessage(text, recipient);
    if (!message) {
      appendMessage("System", "Encryption failed.");
      return;
    }

    message = "Encrypted:" + message; // Markerar att meddelandet är krypterat.
    sentMessages.set(message, { text, recipient });
  }

  socket.send(JSON.stringify({ message }));
  $("#messageinputBox").val("");
});

// Stänger WebSocket-anslutningen om den är öppen och rensar sessionsdatan.
// Skickar sedan tillbaka användaren till startsidan (index.html).
$("#msgForm").on("reset", function () {
  if (socket) {
    socket.close();
    selectedPrivateKey = "";
    sentMessages.clear();
    window.location.replace("index.html"); // Replace förhindrar att chatthistoriken sparas.
  }
})
});