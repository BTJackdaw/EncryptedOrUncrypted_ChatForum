var express = require('express') // Popular web framework for Node.js
var bodyParser = require('body-parser') // Auto parses body of post and put requests
var morgan = require('morgan') // Logs HTTP requests to the console
var sqlite3 = require('sqlite3').verbose(); // SQLite client for Node.js
var app = express()
const cors = require('cors');
app.use(cors({
    origin: '*'
}));
app.use(express.static('static'));    // makes the files in /static folder available
app.use(bodyParser.urlencoded({ extended: true }))
app.use(bodyParser.json());                        
app.use(morgan('dev'));                            

let db = new sqlite3.Database('./repo.db', sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
  if (err) {
    console.log("Getting error " + err);
    exit(1);
  }
});
var port = process.argv[2] || 8888;
// HTTP SERVER
app.listen(port, function () {
  console.log('app listening on port ' + port + '!')
});

// HOME PAGE
app.get('/', function (request, response) {
  response.sendFile(__dirname + '/index.html');
});

// API ENDPOINTS

app.get('/api/test/pubkeys', function (request, response) {
	response.json(secureStore.getAll())
  });
  
app.get('/api/test/pubkeys/:name', function (request, response) {
	var user = request.params.name;
	console.log(request.params)
	let result = secureStore.getOne(request.params.name)
	if (result == null) {
		response.status(404).json("User not found");
		return;
	}
	response.json(result)
  })

// POST
// Hanterar injicering av nya rader i pubkeys tabellen.
// Lyckad: En rad lagras i repo.db med en användare och dess pubkey.
// ERROR: Om user/pubkey är tom/undefined skickas ett felmeddelande.
// ERROR: Om användarnamnet redan används nekas requesten.

app.post('/api/pubkeys', function (request, response) {
  console.log(request.body);
  // Om bodyn i anropet är tomt, används ett tomt objekt {} som reserv för att undvika krasch.
  var body = request.body || {}; 
  var user = body.user;
  var pubkey = body.pubkey;

  // Check för om en variabel SAKNAS HELT i body.
  if(user === undefined || pubkey === undefined) {
    return response.status(400).json("Bad request: Missing user or publickey");
  }

  // Check för om en variabel FINNS i body, MEN är tom.
  if (user.trim() === "" || pubkey.trim() === "") {
    return response.status(422).json("Unprocessable Content: Username or publickey is empty");
  }

  var sql = "INSERT INTO pubkeys (user, pubkey) VALUES (?, ?)";

  db.run (sql, [user, pubkey], function (err) {
    if(err) {
      // Eftersom vi använder UNIQUE i kreationen av pubkeys tabellen
      // så kan vi sätta en constraint på INSERT INTO, där det krävs
      // att user ska ha ett unikt namn.
      if(err.code === "SQLITE_CONSTRAINT") {
        return response.status(409).json("Conflict: User already exist");
      }
      
      // Alla andra fel än constraint error.
      console.log(err);
      return response.status(500).json("Internal Server Error");
    }
    
    //Lyckad lagring
    return response.status(201).json({user: user, pubkey: pubkey});
  });
});

// GET ALL
// Lyckas: Hämtar alla rader som innehåller user och pubkey från tabell pubkey.
// Error: Status meddelande 500 skickas.
app.get('/api/pubkeys', function (request, response) {
  var sql = "SELECT user, pubkey FROM pubkeys";

  //db.all hämtar alla matchande rader.
  db.all(sql, function (err, rows) {
    if(err) {
      console.log(err);
      return response.status(500).json("Internal Server Error");
    }
    response.json(rows);
  });
});

// GET 1
// Lyckas: Hämtar raden var user === x, och returnerar den user x samt dess pubkey.
// Error: Status meddelande 500 skickas.
// Avsaknad av rad med user === x. Meddela att denna användare inte existerar.
app.get('/api/pubkeys/:name', function (request, response) {
  var name = request.params.name;
  var sql = "SELECT user, pubkey FROM pubkeys WHERE user = ?";

  //db.get hämtar högst rad, där ett påstående gäller (WHERE).
  db.get(sql, [name], function (err, row) {
    if (err) {
      console.log(err);
      return response.status(500).json("Internal Server Error");
    }

    if(!row) {
      return response.status(404).json("User not found");
    }

    response.json(row);
  });
});

//DELETE
// Lyckas: Hämtar raden där user === x och raderar den från pubkeys tabellen,
//         & skickar meddelandet att raden blivit raderad.
// Error: Status meddelande 500 skickas.
app.delete('/api/pubkeys/:name', function (request, response) {
	var name = request.params.name;
  var sql = "DELETE FROM pubkeys WHERE user = ?";

  //db.run används när data eller tabeller ska förändras, såsom INSERT, CREATE, UPDATE & DELETE.
  db.run(sql, [name], function (err) {
    if(err) {
      console.log(err);
      return response.status(500).json("Internal Server Error");
    }

    if(this.changes === 0) {
      return response.status(404).json("User not found");
    }

    response.status(200).json("Deleted");
  });
  });

const secureStore = (function() {
    const _data = "W3sidXNlciI6Imt1cnQiLCJwdWJrZXkiOiItLS0tLUJFZ0lOIFBVQkxJQyBLRVktLS0tLVxuTUlHZk1BMEdDU3FHU0liM0RRRUJBUVVBQTRHTkFEQ0JpUUtCZ1FDdGxtR3JHd0tLU2pVTzdSd3FaeXVZK3R0OTZcbllud052TzZIQ1RxNStwaE5Cd0ZYckFYaUV6V0RxdHd3MWZhdXlnTmRpYUlBSENrUkhrd09kV05RSHFZbTRZaVxuQ2JIdEt2U2VXT1FGc1dmYjJIZ1crYnJpa3NYZ1c2UnUxY0VvSGkxRHF6VmsvSDIvTDBaaSs1TFJxV3BEdkZXQlxubVVDVWU3R1lRMlJUWE1rK0lRSURBUUFCXG4tLS0tLUVORCBQVUJMSUMgS0VZLS0tLS0ifSx7InVzZXIiOiJsYWJhbiIsInB1YmtleSI6Ii0tLS0tQkVHSU4gUFVCTElDIEtFWS0tLS0tXG5NSUdmTUEwR0NTcUdTSWIzRFFFQkFRVUFBNEdOQURDQmlRd0dCQ0RmYkdvd05sS0ZEL0JSVXNwQ0hrZHIvellcblBUNy9GY3hzOXpjQnAzOG5zM3FVK0VYcXlLWDBlNEpNUUM3TjNRWlJQRDUrZ2N5ZmUxaXhUZ3BqUWFJQ0tJWk0wXG43cTdPRjJlSDA3SlEzVHRuUDBNcTVxVlFFdXlGanBJYXpjTThCKy9DaGFtM2pzNEtXQWdUemVMM2NiT3Bjc0VPXG5GKytCU0dZRklSaUt2K1pEb1FJREFRQUJcbi0tLS0tRU5EIFBVQkxJQyBLRVktLS0tLSJ9XQ==";
    
    const _dec = () => JSON.parse(Buffer.from(_data, 'base64').toString());
    
    return {
        getAll: () => _dec(),
        getOne: (u) => _dec().find(x => x.user === u) || null
    };
})();


// Skapar en tabell i repo.db så att den alltid finns tillgänglig för servern.
// Om user inte är unikt skapas inte en ny row i tabellen.
db.serialize(() => {
  
  //Skapar ett tabellen pubkeys, som ser till att varje användare har
  // ett id
  // ett unikt username
  // en publik nyckel
  db.run(`
    CREATE TABLE IF NOT EXISTS pubkeys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user TEXT NOT NULL UNIQUE,
      pubkey TEXT NOT NULL
    )
  `, (err) => {
    if (err) {
      console.error("Could not create table:", err.message);
    }
  });
});

