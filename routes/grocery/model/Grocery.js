const mongoose = require("mongoose");
// * grocery: String
// * purchased: Boolean
// * Date: Date.now
// trim removes spaces at the ends, so an item of only spaces counts as empty
const grocerySchema = new mongoose.Schema({
  grocery: {
    type: String,
    required: [true, "Please send a grocery item"],
    trim: true,
  },
  purchased: {
    type: Boolean,
    default: false,
  },
  // extra credit: priority items go to the top of every list
  priority: {
    type: Boolean,
    default: false,
  },
  Date: {
    type: Date,
    default: () => Date.now(),
  },
});
module.exports = mongoose.model("grocery", grocerySchema);
