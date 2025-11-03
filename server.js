// ==================== Imports ====================
const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const nodemailer = require("nodemailer");
const multer = require("multer");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();
const fs = require("fs");
const cors = require("cors");
const bcrypt = require("bcryptjs");


// ==================== App Setup ====================
const app = express();
const PORT = 5000; // ✅ Match frontend port or adjust in HTML (was 5000)

// ==================== Middleware ====================
app.use(cors({ origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] }));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(session({ secret: "secretkey", resave: false, saveUninitialized: true }));
app.use(express.static(path.join(__dirname, "public")));

// ==================== Admin Credentials ====================
const ADMIN_USER = "vintagecar9@gmail.com";
const ADMIN_PASS = "Vintagecar912f@#";

// ==================== File Upload Setup ====================
const upload = multer({ dest: "public/uploads/" });

// ==================== Database Setup ====================
let db = new sqlite3.Database("./messages.db", (err) => {
  if (err) console.error(err.message);
  else console.log("✅ Connected to SQLite database.");
});

db.run(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT,
    subject TEXT,
    message TEXT
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  )
`);
db.run(`
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    carName TEXT,
    name TEXT,
    email TEXT,
    date TEXT,
    hours TEXT
  )
`);
// ==================== Contact Form ====================
app.post("/contact", (req, res) => {
  const { name, email, subject, message } = req.body;
  if (!name || !email || !message)
    return res.status(400).send("All fields are required.");

  db.run(
    "INSERT INTO messages (name, email, subject, message) VALUES (?, ?, ?, ?)",
    [name, email, subject || "No subject", message],
    function (err) {
      if (err) {
        console.error(err.message);
        return res.status(500).send("Database error.");
      }

      console.log("💬 Message saved to database.");

      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: "vintagecar9@gmail.com",
          pass: "ccec zamr lxmj fyqb", // Gmail app password
        },
      });

      const mailOptions = {
        from: `"${name}" <${email}>`,
        to: "vintagecar9@gmail.com",
        subject: `Contact Form: ${subject || "No Subject"}`,
        text: `Name: ${name}\nEmail: ${email}\nMessage:\n${message}`,
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.error(error);
          res.status(500).send("Error sending email.");
        } else {
          console.log("📧 Email sent:", info.response);
          res.send("Your message has been sent successfully!");
        }
      });
    }
  );
});

// ==================== Messages CRUD ====================
app.get("/api/messages", (req, res) => {
  db.all("SELECT * FROM messages ORDER BY id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get("/api/messages/:id", (req, res) => {
  db.get("SELECT * FROM messages WHERE id = ?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: "Message not found" });
    res.json(row);
  });
});

app.put("/api/messages/:id", (req, res) => {
  const { name, email, subject, message } = req.body;
  db.run(
    "UPDATE messages SET name=?, email=?, subject=?, message=? WHERE id=?",
    [name, email, subject, message, req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: "Message not found" });
      res.json({ success: true });
    }
  );
});

app.delete("/api/messages/:id", (req, res) => {
  db.run("DELETE FROM messages WHERE id=?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: "Message not found" });
    res.json({ success: true });
  });
});

// ==================== Login System ====================

// Admin login
app.post("/admin/login", (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS)
    res.json({ success: true });
  else
    res.json({ success: false, message: "Invalid username or password." });
});

// ✅ User login (works with bcrypt)
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).send("Missing credentials.");

  db.get(
    "SELECT * FROM users WHERE (email = ? OR username = ?)",
    [username, username],
    (err, user) => {
      if (err) return res.status(500).send("Database error.");
      if (!user) return res.status(401).send("Invalid email/username or password.");

      // ✅ Compare hashed password
      const valid = bcrypt.compareSync(password, user.password);
      if (!valid) return res.status(401).send("Invalid email/username or password.");

      req.session.user = user;
      res.send("User login successful!");
    }
  );
});
// ==================== File Management ====================
app.post("/update-style", (req, res) => {
  console.log("New Style:", req.body);
  res.send("✅ Style updated successfully!");
});

app.post("/update-content", (req, res) => {
  console.log("New About Text:", req.body.aboutText);
  res.send("✅ Content updated successfully!");
});

app.post("/upload-gallery", upload.single("galleryImage"), (req, res) => {
  if (!req.file) return res.status(400).send("No file uploaded.");
  console.log("📸 Uploaded:", req.file.filename);
  res.send("✅ Image uploaded successfully!");
});

// ==================== Admin Page Protection ====================
app.get("/admin.html", (req, res) => {
  if (req.session && req.session.admin)
    res.sendFile(path.join(__dirname, "public", "admin.html"));
  else
    res.redirect("/login.html");
});

// ==================== Password Reset System ====================

let resetCodes = {}; // Temporary in-memory storage

function generateResetCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Gmail transporter (use app password)
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "vintagecar9@gmail.com",
    pass: "ccec zamr lxmj fyqb", // ⚠️ replace this
  },
});

// ✅ Step 1: Send Reset Code
app.post("/send-reset-code", (req, res) => {
  const { email } = req.body;
  if (!email) return res.json({ success: false, message: "Email is required." });

  db.get("SELECT * FROM users WHERE email = ?", [email], (err, user) => {
    if (err) return res.status(500).json({ success: false, message: "Database error." });
    if (!user) return res.json({ success: false, message: "No user found with that email." });

    const code = generateResetCode();
    resetCodes[email] = { code, expires: Date.now() + 10 * 60 * 1000 }; // expires in 10 mins

    const mailOptions = {
      from: '"Vintage Wheels" <vintagecar9@gmail.com>',
      to: email,
      subject: "🔐 Password Reset Code - Vintage Wheels",
      text: `Your 6-digit password reset code is: ${code}\nThis code will expire in 10 minutes.`,
    };

    transporter.sendMail(mailOptions, (error, info) => {
      if (error) {
        console.error(error);
        return res.json({ success: false, message: "Failed to send reset code." });
      }
      console.log("📩 Reset code sent:", info.response);
      res.json({ success: true, message: "Reset code sent successfully!" });
    });
  });
});

// ✅ Step 2: Change Password (secure version with bcrypt)
app.post("/change-password", (req, res) => {
  const { email, code, newPassword } = req.body;
  if (!email || !code || !newPassword)
    return res.json({ success: false, message: "All fields are required." });

  const record = resetCodes[email];
  if (!record) return res.json({ success: false, message: "No reset code found." });
  if (Date.now() > record.expires)
    return res.json({ success: false, message: "Code expired." });
  if (record.code !== code)
    return res.json({ success: false, message: "Invalid reset code." });

  // ✅ Hash the new password
  const hashedPassword = bcrypt.hashSync(newPassword, 10);

  db.run("UPDATE users SET password = ? WHERE email = ?", [hashedPassword, email], function (err) {
    if (err) return res.status(500).json({ success: false, message: "Database error." });
    if (this.changes === 0) return res.json({ success: false, message: "User not found." });

    delete resetCodes[email];
    res.json({ success: true, message: "Password updated successfully!" });
  });
});
// POST: Book a car
app.post("/book-car", (req, res) => {
  const { carName, name, email, date, hours } = req.body;

  if (!carName || !name || !email || !date || !hours) {
    return res.status(400).json({ success: false, message: "All fields required!" });
  }

  // Save booking to database
  const query = `INSERT INTO bookings (carName, name, email, date, hours) VALUES (?, ?, ?, ?, ?)`;
  db.run(query, [carName, name, email, date, hours], function (err) {
    if (err) {
      console.error("Database insert error:", err);
      return res.status(500).json({ success: false, message: "Failed to book car." });
    }

    // Send confirmation email (optional)
    const mailOptions = {
      from: "youremail@gmail.com",
      to: email,
      subject: `Booking Confirmed - ${carName}`,
      text: `Hello ${name},\n\nYour booking for "${carName}" on ${date} for ${hours} has been confirmed!\n\nThank you for choosing Vintage Wheels.`
    };

    transporter.sendMail(mailOptions, error => {
      if (error) {
        console.log("⚠️ Email not sent:", error);
      } else {
        console.log("📧 Confirmation email sent to:", email);
      }
    });

    res.json({ success: true, message: "Booking successful! Check your email for confirmation." });
  });
});

// GET: Show all bookings (for admin)
app.get("/bookings", (req, res) => {
  db.all("SELECT * FROM bookings ORDER BY id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ success: false, message: "Error fetching bookings" });
    res.json(rows);
  });
});
// ==================== POST route ====================
app.post("/book-car", (req, res) => {
  const { carName, name, email, date, hours } = req.body;

  console.log("Booking received:", req.body);

  if (!carName || !name || !email || !date || !hours) {
    return res.json({ success: false, message: "Please fill all fields!" });
  }

  // You can store booking info in database here
  // Example success response:
  res.json({
    success: true,
    message: `Booking confirmed for ${carName} on ${date} (${hours})!`,
  });
});

// ==================== Start Server ====================
app.listen(PORT, () => console.log(`✅ Server running at http://localhost:${PORT}`));