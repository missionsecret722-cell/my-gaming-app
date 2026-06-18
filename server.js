const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());
app.use(cors());

const JWT_SECRET = "SUPER_SECRET_GILDED_KEY_2026";
const DATA_FILE = path.join(__dirname, 'database.json');

// Database initialization helper (Automatic Local JSON Database Setup)
if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ users: [], requests: [] }, null, 2));
}

const readData = () => JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const writeData = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

// 1. Real Register API (Strictly Naye User ko 15 Coins Milenge)
app.post('/api/register', async (req, res) => {
    try {
        const { fullName, username, mobileNumber, password } = req.body;
        const db = readData();

        const existingUser = db.users.find(u => u.username === username);
        if (existingUser) return res.status(400).json({ error: "Username pehle se exist karta hai!" });

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = {
            id: uuidv4(),
            fullName,
            username,
            mobileNumber,
            password: hashedPassword,
            balance: 15 // STRICTLY LOCKED TO 15 COINS FOR NEW USERS
        };

        db.users.push(newUser);
        writeData(db);

        const token = jwt.sign({ username: username }, JWT_SECRET);
        res.json({ token, username: username, balance: 15 });
    } catch (err) {
        res.status(500).json({ error: "Server Error!" });
    }
});

// 2. Real Login API (Checking real registered users)
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const db = readData();

        const user = db.users.find(u => u.username === username);
        if (!user) return res.status(400).json({ error: "User nahi mila! Pehle Register karein." });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ error: "Galat Password!" });

        const token = jwt.sign({ username: user.username }, JWT_SECRET);
        res.json({ token, username: user.username, balance: user.balance });
    } catch (err) {
        res.status(500).json({ error: "Server Error!" });
    }
});

// Token Verification Middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.sendStatus(401);
    jwt.verify(authHeader, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// 3. Secure Game Logic API (Strict 25% Winning Rate Lock)
app.post('/api/play', authenticateToken, async (req, res) => {
    const { gameType, betAmount, prediction } = req.body;
    const db = readData();
    
    const userIndex = db.users.findIndex(u => u.username === req.user.username);
    if (userIndex === -1) return res.status(400).json({ error: "User session expired!" });
    
    const user = db.users[userIndex];

    if (user.balance < betAmount || betAmount < 10) {
        return res.status(400).json({ error: "Invalid Balance ya Bet Amount!" });
    }

    // Mathematical control boundary to restrict win rate strictly to 25% (20% - 30% range)
    const winChance = 0.25; 
    const isWin = Math.random() < winChance;

    let serverOutcome;
    let payoutMultiplier = 0;

    if (gameType === 'Dice') {
        if (isWin) {
            serverOutcome = [2, 4, 6][Math.floor(Math.random() * 3)]; // Even numbers win
            payoutMultiplier = 2;
        } else {
            serverOutcome = [1, 3, 5][Math.floor(Math.random() * 3)]; // Odd numbers lose
        }
    } else if (gameType === 'Prediction') {
        if (isWin && prediction !== undefined) {
            serverOutcome = parseInt(prediction); // Force winning match
            payoutMultiplier = 8;
        } else {
            let fakeNum;
            do { fakeNum = Math.floor(Math.random() * 10); } 
            while (fakeNum === parseInt(prediction)); // Force non-matching lose
            serverOutcome = fakeNum;
        }
    } else if (gameType === 'LuckySpin') {
        serverOutcome = isWin ? "WIN" : "LOSE";
        payoutMultiplier = isWin ? 2 : 0;
    }

    // Update real balance inside the local database state
    if (isWin) {
        user.balance = user.balance - betAmount + (betAmount * payoutMultiplier);
    } else {
        user.balance = user.balance - betAmount;
    }

    db.users[userIndex] = user;
    writeData(db);

    res.json({ isWin, serverOutcome, newBalance: user.balance });
});

// 4. Wallet Requests Handler
app.post('/api/transaction', authenticateToken, async (req, res) => {
    const { type, amount } = req.body;
    const db = readData();
    const newId = uuidv4();

    db.requests.push({ id: newId, username: req.user.username, type, amount, status: 'Pending' });
    writeData(db);

    res.json({ uuid: newId });
});

app.listen(3000, () => console.log("Server running on port 3000"));
