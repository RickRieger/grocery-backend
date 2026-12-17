const Grocery = require("../model/Grocery");

// Sends a short message for an error, never the error object itself,
// which can include database details
function handleError(res, e) {
  // an item that breaks the schema's rules (no text)
  if (e.name === "ValidationError") {
    return res.status(400).json({ message: Object.values(e.errors)[0].message });
  }
  // an id that isn't a MongoDB ObjectId (24 hex characters)
  if (e.name === "CastError" && e.path === "_id") {
    return res.status(400).json({ message: "That isn't a valid id" });
  }
  console.error(e);
  res.status(500).json({ message: "Something went wrong on the server" });
}

// Answers with the item, or 404 when no item has that id
// (Mongoose returns null for that, which isn't an error)
function sendGrocery(res, grocery) {
  if (!grocery) {
    return res.status(404).json({ message: "No grocery item with that id" });
  }
  res.json({ payload: grocery });
}

// Priority items first (extra credit), then by date: oldest first, or
// newest first with ?sort=desc
function listOrder(sort) {
  return { priority: -1, Date: sort === "desc" ? -1 : 1 };
}

// Changes one true/false field of an item: { "<field>": true } or false
function updateFlag(field) {
  return async function (req, res) {
    if (typeof req.body[field] !== "boolean") {
      return res.status(400).json({ message: `Please send ${field}: true or false` });
    }
    try {
      let updatedGrocery = await Grocery.findByIdAndUpdate(
        req.params.id,
        { [field]: req.body[field] },
        { returnDocument: "after" }
      );
      sendGrocery(res, updatedGrocery);
    } catch (e) {
      handleError(res, e);
    }
  };
}

async function getAllGroceryItems(req, res) {
  try {
    let allGroceryItems = await Grocery.find({}).sort(listOrder());
    res.json({ payload: allGroceryItems });
  } catch (e) {
    handleError(res, e);
  }
}

async function createGroceryItem(req, res) {
  try {
    let createdGroceryItem = new Grocery({
      grocery: req.body.grocery,
      priority: req.body.priority === true,
    });
    let savedGroceryItem = await createdGroceryItem.save();
    res.json({ payload: savedGroceryItem });
  } catch (e) {
    handleError(res, e);
  }
}

// changes the name of an item (and nothing else)
async function updateGrocery(req, res) {
  if (req.body.grocery === undefined) {
    return res.status(400).json({ message: "Please send a grocery item" });
  }
  try {
    let updatedGrocery = await Grocery.findByIdAndUpdate(
      req.params.id,
      { grocery: req.body.grocery },
      { returnDocument: "after", runValidators: true }
    );
    sendGrocery(res, updatedGrocery);
  } catch (e) {
    handleError(res, e);
  }
}

// { "purchased": true } or false
const updateGroceryPurchased = updateFlag("purchased");

// extra credit: { "priority": true } or false
const updateGroceryPriority = updateFlag("priority");

async function deleteGrocery(req, res) {
  try {
    sendGrocery(res, await Grocery.findByIdAndDelete(req.params.id));
  } catch (e) {
    handleError(res, e);
  }
}

// every item, oldest first, or newest first with ?sort=desc
async function sortGroceryByDate(req, res) {
  try {
    let foundGrocery = await Grocery.find({}).sort(listOrder(req.query.sort));
    res.json({ payload: foundGrocery });
  } catch (e) {
    handleError(res, e);
  }
}

// only the purchased items (?isPurchased=true) or the others
// (?isPurchased=false), newest first when ?sort=desc is added
async function sortGroceryByPurchased(req, res) {
  const { isPurchased, sort } = req.query;
  if (isPurchased !== "true" && isPurchased !== "false") {
    return res
      .status(400)
      .json({ message: "Please send ?isPurchased=true or ?isPurchased=false" });
  }
  try {
    let foundGrocery = await Grocery.find({ purchased: isPurchased === "true" }).sort(
      listOrder(sort)
    );
    res.json({ payload: foundGrocery });
  } catch (e) {
    handleError(res, e);
  }
}

module.exports = {
  getAllGroceryItems,
  createGroceryItem,
  updateGrocery,
  updateGroceryPurchased,
  updateGroceryPriority,
  deleteGrocery,
  sortGroceryByDate,
  sortGroceryByPurchased,
};
