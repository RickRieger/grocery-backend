# Grocery List API (Express + MongoDB)

[![Tests](https://github.com/RickRieger/grocery-backend/actions/workflows/tests.yml/badge.svg)](https://github.com/RickRieger/grocery-backend/actions/workflows/tests.yml)

The back end for my grocery list app, [grocery-frontend](https://github.com/RickRieger/grocery-frontend). It's an **Express** API that saves grocery items to **MongoDB** through **Mongoose**. I built the two at the **Code Immersives** bootcamp in New York City (**June 2021**), right after the [todo app](https://github.com/RickRieger/todo-backend) with the same design.

It's set up to run for free on **Render**, with the database on **MongoDB Atlas** (see [Host it for free](#host-it-for-free)). The badge above shows the latest test run on GitHub Actions.

## Routes

All routes start with `/api/grocery`, and every answer is JSON. An item looks like `{ "_id", "grocery", "purchased", "priority", "Date" }`.

| Method and path | Body or query | What it does |
| --- | --- | --- |
| `GET /api/grocery` | | lists these routes |
| `GET /get-all-grocery-items` | | every item, priority first, then oldest first |
| `POST /create-grocery-item` | `{ "grocery": "milk" }`, optionally `"priority": true` | adds an item |
| `PUT /update-grocery-by-id/:id` | `{ "grocery": "oat milk" }` | renames an item (nothing else changes) |
| `PUT /update-purchased-by-id/:id` | `{ "purchased": true }` or `false` | marks it bought or not |
| `PUT /update-priority-by-id/:id` | `{ "priority": true }` or `false` | moves it to the top of the list, or back |
| `DELETE /delete-grocery-by-id/:id` | | deletes an item |
| `GET /get-grocery-by-sort` | `?sort=asc` or `?sort=desc` | every item, oldest or newest first |
| `GET /get-grocery-by-purchased` | `?isPurchased=true` or `false`, optionally `&sort=desc` | only bought, or only not-bought items |

**Errors** answer with `{ "message": "..." }`:

- **400:** an item with no name, an id that isn't a valid MongoDB id, or a true/false field that isn't `true` or `false`
- **404:** no item has that id, or the path doesn't exist
- **500:** anything else; the details go to the server's log, never to the client

## How it works

The code follows the router, controller and model pattern:

| File | Its job |
| --- | --- |
| [`app.js`](app.js) | sets up Express: CORS, logging, reading JSON, the router, and JSON errors |
| [`bin/www`](bin/www) | connects to MongoDB and starts the server (`npm start`) |
| [`groceryRouter.js`](routes/grocery/groceryRouter.js) | matches each path to a controller function |
| [`groceryController.js`](routes/grocery/controller/groceryController.js) | does the work for each route with the model |
| [`Grocery.js`](routes/grocery/model/Grocery.js) | the **schema**: what an item holds, and its rules |

**The schema does the checking.** `grocery` is `required` and `trim`med, so an empty name, or one of only spaces, is refused before it reaches the database. `purchased` and `priority` default to `false`, and `Date` to the time the item was saved.

**Priority first.** Every list is sorted by two keys: `priority` (true before false), then `Date`:

```js
function listOrder(sort) {
  return { priority: -1, Date: sort === "desc" ? -1 : 1 };
}
```

So a priority item goes to the top, and when it's unchecked it drops back to its place by date.

## Run it

You need **Node 20.19 or later** and **MongoDB** on your computer.

```bash
npm ci
npm start      # http://localhost:3001/api/grocery, using mongodb://localhost:27017/grocery-backend
npm test       # expected: 12 passing (6 of them need MongoDB)
```

| Setting | What it's for | Without it |
| --- | --- | --- |
| `MONGODB_URI` | the database address | `mongodb://localhost:27017/grocery-backend` |
| `PORT` | the port to listen on | `3001` |
| `CORS_ORIGIN` | which web sites may call the API from a browser (comma-separated) | any site |

The tests in [`app.test.js`](app.test.js) use Node's built-in test runner and `fetch`. They use their own database, `grocery-backend-test`, and empty it before and after. **GitHub Actions** runs them on every push, with a MongoDB server for them.

## Host it for free

The same way as [todo-backend](https://github.com/RickRieger/todo-backend#host-it-for-free), on the same accounts:

1. **MongoDB Atlas:** use the existing free cluster and database user. In the connection string, put `grocery-backend` after `.mongodb.net/`, so the groceries get their own database.
2. **Render:** give Render access to this repo on GitHub, then **New** → **Blueprint** → this repo. [`render.yaml`](render.yaml) sets up a free web service; paste the Atlas connection string into `MONGODB_URI` when Render asks. `CORS_ORIGIN` is already set to `https://rickrieger.github.io`.

The free server sleeps after 15 minutes without visits, and the next request takes up to a minute to wake it.

## Cleanup log

### 2026-12-17

My first commit, on June 20, 2021, built this API with the steps in my notes below. This cleanup fixes a few bugs, finishes the extra credit, updates the packages, and gets it ready to host.

**1. The error handler failed on every error**

*Why:* it ended with `res.json("error", err)`. Express took `"error"` as the status code, so the handler itself threw, and even a mistyped path answered with Express's own error page. Errors now answer JSON with a short message (see [Routes](#routes)). The controller used to send the whole error object, which can include database details; it now sends a short message too.

**2. Updates could change any field**

*Why:* both update routes saved the whole request body, so renaming an item could also change `purchased`, `priority` or `Date`. Each route now changes only its own field:

```js
// before
await Grocery.findByIdAndUpdate({ _id: req.params.id }, req.body, { new: true });

// after
await Grocery.findByIdAndUpdate(
  req.params.id,
  { grocery: req.body.grocery },
  { returnDocument: "after", runValidators: true }
);
```

**3. Empty items, missing items**

*Why:*

- an item with no name was saved; the name is required and trimmed now
- an id with no item answered 200 with `null`; it answers 404 now
- `get-grocery-by-purchased` treated anything but `true` as `false`; it answers 400 now

**4. Extra credit: priority**

*Why:* the assignment's extra credit is a priority checkbox that moves an item to the top. The front end had started the checkbox, but the server never stored it. Items now have a `priority` field, set with the new `update-priority-by-id` route, and priority items come first in every list. The front end gets its half in [grocery-frontend](https://github.com/RickRieger/grocery-frontend).

**5. Packages and setup**

*Why:*

- the ignore file was named `gitignore` without the dot, so Git never read it, and all 1,068 files in `node_modules` were committed; they're untracked now
- `npm audit` reported 14 advisories (3 critical); Mongoose went from 5 to 9, Express and the rest were updated, and the unused `cookie-parser` is gone, so it's 0 now
- the sort route logged the whole request and response with `console.log(req, res)` on every call; it's gone, with the other debugging logs
- the database address, port and allowed site come from settings, for hosting; `render.yaml` is new

**6. Tests, README**

*Why:* the 12 tests and the GitHub Actions workflow are new. The old ReadMe.md held the assignment and my notes from class. Both are below, unchanged, except that my notes' headings moved down a level to fit under this page's, and one code block that was never closed is closed.

## Original assignment (from the instructor)

A-Fullstack- Grocery List
Fullstack - Grocery List

To create a full stack MERN application.

Use create-react-app and express-generator to setup skeleton for the frontend and backend.

Backend:

1. Set up /grocery route, connect router, controller and model

2. Create a grocery Model that has the following-
* grocery: String
* purchased: Boolean
* Date: Date.now

3. Set up all the functionalities in the Controller for these Routes:
* /get-all-groceries
* /create-grocery
* /update-grocery-by-id
* /delete-grocery-by-id

Frontend:

Similar set up to the todo app:

1. Should have an input text to add grocery list items.

2. After each item is added, you can see the grocery item below with 3 option buttons of edit, purchased and delete next to it
* Edit should toggle the grocery item to be able to edit and submit
* Purchased should toggle the grocery item to be crossed out if its purchased
* Delete should delete the grocery item from the list

3. Above the list of items, there should be 4 sorting options
* Sort by date added- Oldest to Newest
* Sort by date added- Newest to Oldest
* Sort by Purchased
* Sort by Not Purchased

Extra Credit- Add a checkbox next to each grocery list item called priority. If the checkbox is checked, the item should automatically go to the top and if it is unchecked, it should go back down the list. Think about what is needed in the front and back.

***Frontend and backend should have its own repo. Submit BOTH repo links in Essay.
***Use meaningful variable names
***Make components, folders and files as needed (Do not put everything in one file)

## My notes from class (2021)

### Steps for Building a Full Stack App
#### Back end


* Install Express
* Install Mongoose
* Install cors
* Uninstall ejs
* Open in vs code
* Delete public and views folders
* Change the port to 3001 from 3000 in the bin folder, JS www file.
* In app.js delete "path stuff", and the "views" stuff, bring in mongoose, bring in cors.
* In app.js, type the following code to make sure mongoose is connected, name the database accordingly.
```
mongoose
  .connect("mongodb://localhost:27017/todo-backend", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => {
    console.log("MongoDB Connected");
  })
  .catch((e) => {
    console.log(e);
  });
```
* In app.js, bring in the router, call express with the variable "app", app.use cors, logger, express.json, express, urlencoded, cookieParser.
* In app.js, change route to the router by adding the "/api" path.
* In app.js, change the response to a json message. All of the above directions look like the following block of code;
```
var createError = require("http-errors");
var express = require("express");
var cookieParser = require("cookie-parser");
var logger = require("morgan");
var mongoose = require("mongoose");
var cors = require("cors");
mongoose
  .connect("mongodb://localhost:27017/todo-backend", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => {
    console.log("MongoDB Connected");
  })
  .catch((e) => {
    console.log(e);
  });
var todoRouter = require("./routes/todo/todoRouter");
var app = express();
app.use(cors());
app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use("/api/todos", todoRouter);
// catch 404 and forward to error handler
app.use(function (req, res, next) {
  next(createError(404));
});
// error handler
app.use(function (err, req, res, next) {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get("env") === "development" ? err : {};
  // render the error page
  res.status(err.status || 500);
  res.json("error", err);
});
module.exports = app;
```
* In the routes folder, delete users.js(or index.js--won't need both)
* Rename one js file that's left (either the index or users) to ___Router.js, in this case it's "groceryRouter.js".  
* In ____Router.js, change the response to a json--"res.json(true);"
* In routes, create another folder named what you like for the project, in this case it's "grocery".
* Inside the newly created folder, make 2 more folders named "controller" and "model".
* Move the ___Router.js (groceryRouter.js) file to the newly created folder that the controller and model are nested in.
* In model folder, create a Model.js file, first letter capitalized (Grocery.js), then create your schema. MAKE SURE THE NAME IS UNIQUE TO THE PROJECT AT MODULE.EXPORTS!!! The schema should look like the following code, based on the to-do app we built previously;
```
const mongoose = require("mongoose");
const todoSchema = new mongoose.Schema({
  todo: {
    type: String,
  },
  isDone: {
    type: Boolean,
    default: false,
  },
  dateAdded: {
    type: Date,
    default: () => Date.now(),
  },
});
module.exports = mongoose.model("todo", todoSchema);

```
* In the controller folder, create a ____Controller.js (groceryController.js) and bring in the route to the model at the top in a variable.(up one level to the model folder, then the js file inside with the schema) `(const Todo = require("../model/Grocery");` Add `module.exports = {};` at the bottom of the file.
* Go through the files and change all instances of var to const.(best practices?)
* In app.js, bring in the _____Router.js (groceryRouter.js)
* "Tell the app to use the ____Router.js (app.use("/api/grocery", groceryRouter))
* Start nodemon and see if "MongoDB is connected" is logged in the console. ;)
* Begin working in the router file and controller file,  building the 'crud' functionality of the app, making sure to properly bring in all functions from the controller to the router and properly export all functions in the controller.
* One by one, check with the app called 'post man' to see if http requests work properly.

---
#### Front End

* start react app in terminal using the generator `npx create-react-app name-of-the-project`
* Delete the things you do not need. (tests, webVitals-in all areas, logos, favicon, app.test)
* In source folder, create a folder called 'components' for further use.
* Inside components, create a folder with a name that represents a collection of your first components.  The name should be capitalized.
* in app.js, delete everything, type rce, hit enter.
* `npm i proptypes axios`
* `npm start` with something typed in app.js, just to see if it's running in the browser.   
* create a state in app.js similar to the todo app state as follows;
```
  state = {
    groceryList: [],
    groceryInput: "",
    error: null,
    errorMessage: "",
  };
```
* Using the `componentDidMount()` and axios

