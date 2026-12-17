var express = require("express");
var router = express.Router();
const {
  getAllGroceryItems,
  createGroceryItem,
  updateGrocery,
  updateGroceryPurchased,
  updateGroceryPriority,
  deleteGrocery,
  sortGroceryByDate,
  sortGroceryByPurchased,
} = require("./controller/groceryController");

const ROUTES = [
  "GET /api/grocery/get-all-grocery-items",
  "POST /api/grocery/create-grocery-item",
  "PUT /api/grocery/update-grocery-by-id/:id",
  "PUT /api/grocery/update-purchased-by-id/:id",
  "PUT /api/grocery/update-priority-by-id/:id",
  "DELETE /api/grocery/delete-grocery-by-id/:id",
  "GET /api/grocery/get-grocery-by-sort?sort=asc|desc",
  "GET /api/grocery/get-grocery-by-purchased?isPurchased=true|false&sort=asc|desc",
];

// GET /api/grocery : the routes in this router
router.get("/", function (req, res) {
  res.json({ routes: ROUTES });
});
router.get("/get-all-grocery-items", getAllGroceryItems);
router.post("/create-grocery-item", createGroceryItem);
router.put("/update-grocery-by-id/:id", updateGrocery);
router.put("/update-purchased-by-id/:id", updateGroceryPurchased);
router.put("/update-priority-by-id/:id", updateGroceryPriority);
router.delete("/delete-grocery-by-id/:id", deleteGrocery);
router.get("/get-grocery-by-sort", sortGroceryByDate);
router.get("/get-grocery-by-purchased", sortGroceryByPurchased);
module.exports = router;
