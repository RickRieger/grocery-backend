var createError = require("http-errors");
var express = require("express");
var logger = require("morgan");
var cors = require("cors");
// The MongoDB connection is made in bin/www (npm start), so the tests
// can load the app and connect to their own test database.
var groceryRouter = require("./routes/grocery/groceryRouter");
var app = express();
// CORS: which web pages may call this API from the browser. Set
// CORS_ORIGIN to a comma-separated list (the hosted copy allows only
// https://rickrieger.github.io). Without it, any page may, which is
// handy on your own computer.
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim())
  : "*";
app.use(cors({ origin: allowedOrigins }));
app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use("/api/grocery", groceryRouter);
// catch 404 and forward to error handler
app.use(function (req, res, next) {
  next(createError(404));
});
// error handler: answers in JSON with a short message. (It used to call
// res.json("error", err), which Express read as status code "error", so
// the handler itself failed.)
app.use(function (err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    console.error(err);
  }
  let message = "Something went wrong on the server";
  if (status === 404) {
    message = `Nothing at ${req.method} ${req.originalUrl}`;
  } else if (err.type === "entity.parse.failed") {
    message = "The request body isn't valid JSON";
  } else if (err.expose) {
    message = err.message;
  }
  res.status(status).json({ message });
});
module.exports = app;
