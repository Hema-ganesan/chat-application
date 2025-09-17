const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// MongoDB connection
mongoose.connect("mongodb://127.0.0.1:27017/chatdb", {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(()=>console.log("✅ MongoDB connected"))
.catch(err=>console.log("❌ MongoDB error:", err));

// MongoDB schema
const messageSchema = new mongoose.Schema({
  sender: String,
  message: String,
  timestamp: { type: Date, default: Date.now },
  status: { type: String, default: "sent" }, // sent, delivered, read
  reactions: [{ user:String, emoji:String }],
  type: { type: String, default: "text" }, // text/image
  image: String // Base64 for images
});
const Message = mongoose.model("Message", messageSchema);

// REST endpoint (optional)
app.get("/messages", async (req,res)=>{
  const messages = await Message.find().sort({ timestamp:1 });
  res.json(messages);
});

// Socket.io
io.on("connection", async socket=>{
  console.log("🟢 User connected:", socket.id);

  // Send chat history
  const history = await Message.find().sort({ timestamp:1 }).limit(50);
  socket.emit("chatHistory", history);

  // New message
  socket.on("chatMessage", async data=>{
    const newMessage = new Message(data);
    await newMessage.save();
    io.emit("chatMessage", newMessage);
  });

  // Typing indicator
  socket.on("typing", data=>{
    socket.broadcast.emit("typing", data);
  });

  // Delete message
  socket.on("deleteMessage", id=>{
    Message.findByIdAndDelete(id).then(()=>{
      io.emit("deleteMessage", id);
    });
  });

  // Edit message
  socket.on("editMessage", data=>{
    Message.findByIdAndUpdate(data.id,{message:data.message},{new:true})
    .then(updated=> io.emit("editMessage", updated));
  });

  // Add reaction
  socket.on("addReaction", data=>{
    Message.findById(data.id).then(msg=>{
      msg.reactions.push({user:data.user,emoji:data.emoji});
      msg.save().then(updated=> io.emit("updateReaction", updated));
    });
  });

  socket.on("disconnect", ()=>console.log("🔴 User disconnected:", socket.id));
});

const PORT = 3000;
server.listen(PORT, ()=>console.log(`🚀 Server running at http://localhost:${PORT}`));
