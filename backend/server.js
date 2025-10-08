// ============================================
// 1. IMPORT REQUIRED PACKAGES
// ============================================

const express = require('express');        // Web server framework
const mongoose = require('mongoose');      // MongoDB connection
const bcrypt = require('bcryptjs');        // Password encryption
const jwt = require('jsonwebtoken');       // Authentication tokens
const cors = require('cors');              // Cross-origin requests
const nodemailer = require('nodemailer');  // Email sending
const path = require('path');              // File path handling
require('dotenv').config();                // Load environment variables

// ============================================
// 2. CREATE EXPRESS APP
// ============================================

const app = express();

// Middleware - Functions that process requests
app.use(express.json());                   // Parse JSON data
app.use(cors());                           // Enable CORS
app.use(express.static(path.join(__dirname, '../frontend'))); // Serve frontend files
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});
// ============================================
// 3. CONNECT TO DATABASE
// ============================================

mongoose.connect(process.env.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log('✅ MongoDB Connected Successfully'))
.catch(err => console.error('❌ MongoDB Connection Error:', err));

// ============================================
// 4. CREATE DATA MODELS (Database Schemas)
// ============================================

// User Model - Defines how user data is stored
const userSchema = new mongoose.Schema({
    fullName: { 
        type: String, 
        required: true 
    },
    email: { 
        type: String, 
        required: true, 
        unique: true 
    },
    phone: { 
        type: String, 
        required: true 
    },
    password: { 
        type: String, 
        required: true 
    },
    enrollmentDate: { 
        type: Date, 
        default: Date.now 
    },
    paymentStatus: { 
        type: String, 
        enum: ['pending', 'completed', 'failed'], 
        default: 'pending' 
    },
    paymentId: String,
    workshopAccess: { 
        type: Boolean, 
        default: false 
    },
    certificateIssued: { 
        type: Boolean, 
        default: false 
    },
    certificateId: String,
    attendance: [{
        module: String,
        completed: Boolean,
        completedAt: Date
    }]
}, { 
    timestamps: true  // Automatically add createdAt and updatedAt
});

const User = mongoose.model('User', userSchema);

// Payment Model - Stores payment information
const paymentSchema = new mongoose.Schema({
    userId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    amount: { 
        type: Number, 
        required: true 
    },
    currency: { 
        type: String, 
        default: 'INR' 
    },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    razorpaySignature: String,
    status: { 
        type: String, 
        enum: ['pending', 'completed', 'failed'], 
        default: 'pending' 
    }
}, { 
    timestamps: true 
});

const Payment = mongoose.model('Payment', paymentSchema);

// Certificate Model - Stores certificates
const certificateSchema = new mongoose.Schema({
    userId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    certificateId: { 
        type: String, 
        required: true, 
        unique: true 
    },
    issuedDate: { 
        type: Date, 
        default: Date.now 
    },
    modulesCompleted: [String],
    verificationCode: String
}, { 
    timestamps: true 
});

const Certificate = mongoose.model('Certificate', certificateSchema);

// ============================================
// 5. AUTHENTICATION MIDDLEWARE
// ============================================

// This function checks if user is logged in
const authenticateToken = (req, res, next) => {
    // Get token from request header
    const token = req.header('Authorization')?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access denied. Please login.' });
    }
    
    try {
        // Verify token is valid
        const verified = jwt.verify(token, process.env.JWT_SECRET);
        req.user = verified;
        next(); // Continue to next function
    } catch (error) {
        res.status(400).json({ error: 'Invalid token' });
    }
};

// ============================================
// 6. EMAIL CONFIGURATION
// ============================================

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    }
});

// Function to send welcome email
const sendWelcomeEmail = async (user) => {
    try {
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: 'Welcome to AI Tools Workshop! 🚀',
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px;">
                    <h2 style="color: #1a2942;">Welcome ${user.fullName}!</h2>
                    <p>Thank you for enrolling in the AI Tools Workshop.</p>
                    <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
                        <h3>Your Enrollment Details:</h3>
                        <ul>
                            <li><strong>Email:</strong> ${user.email}</li>
                            <li><strong>Date:</strong> ${new Date().toLocaleDateString()}</li>
                        </ul>
                    </div>
                    <p>Complete the payment of ₹9 to access workshop materials.</p>
                    <p>Best regards,<br>AI Workshop Team</p>
                </div>
            `
        };
        
        await transporter.sendMail(mailOptions);
        console.log('✅ Welcome email sent to:', user.email);
    } catch (error) {
        console.error('❌ Email error:', error.message);
    }
};

console.log('✅ Server file loaded successfully');
console.log('📝 Ready to add API routes...');
// ============================================
// 7. API ROUTES
// ============================================

// -------- USER REGISTRATION --------
app.post('/api/register', async (req, res) => {
    try {
        const { fullName, email, phone, password } = req.body;
        
        // Validate all fields are provided
        if (!fullName || !email || !phone || !password) {
            return res.status(400).json({ 
                error: 'All fields are required' 
            });
        }
        
        // Check if user already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ 
                error: 'Email already registered' 
            });
        }
        
        // Encrypt password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // Create new user
        const user = new User({
            fullName,
            email,
            phone,
            password: hashedPassword
        });
        
        await user.save();
        
        // Send welcome email
        await sendWelcomeEmail(user);
        
        res.status(201).json({ 
            message: 'Registration successful! Please login.',
            userId: user._id 
        });
        
        console.log('✅ New user registered:', email);
        
    } catch (error) {
        console.error('❌ Registration error:', error);
        res.status(500).json({ error: 'Registration failed' });
    }
});

// -------- USER LOGIN --------
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        // Find user by email
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ 
                error: 'Invalid email or password' 
            });
        }
        
        // Check password
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(400).json({ 
                error: 'Invalid email or password' 
            });
        }
        
        // Create authentication token
        const token = jwt.sign(
            { userId: user._id, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: '7d' } // Token valid for 7 days
        );
        
        res.json({ 
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                workshopAccess: user.workshopAccess
            }
        });
        
        console.log('✅ User logged in:', email);
        
    } catch (error) {
        console.error('❌ Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// -------- GET USER PROFILE --------
app.get('/api/profile', authenticateToken, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select('-password');
        res.json(user);
    } catch (error) {
        console.error('❌ Profile error:', error);
        res.status(500).json({ error: 'Failed to fetch profile' });
    }
});

// -------- CREATE PAYMENT ORDER --------
app.post('/api/create-order', authenticateToken, async (req, res) => {
    try {
        const Razorpay = require('razorpay');
        
        const razorpay = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET
        });
        
        const options = {
            amount: 900, // ₹9 in paise (1 rupee = 100 paise)
            currency: 'INR',
            receipt: `receipt_${Date.now()}`,
            notes: {
                userId: req.user.userId
            }
        };
        
        const order = await razorpay.orders.create(options);
        
        // Save payment record
        const payment = new Payment({
            userId: req.user.userId,
            amount: 9,
            razorpayOrderId: order.id
        });
        
        await payment.save();
        
        res.json({ 
            orderId: order.id, 
            amount: order.amount 
        });
        
        console.log('✅ Payment order created:', order.id);
        
    } catch (error) {
        console.error('❌ Payment order error:', error);
        res.status(500).json({ error: 'Failed to create order' });
    }
});

// -------- VERIFY PAYMENT --------
app.post('/api/verify-payment', authenticateToken, async (req, res) => {
    try {
        const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
        
        const crypto = require('crypto');
        const sign = razorpayOrderId + '|' + razorpayPaymentId;
        const expectedSign = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(sign.toString())
            .digest('hex');
        
        if (razorpaySignature === expectedSign) {
            // Update payment status
            await Payment.findOneAndUpdate(
                { razorpayOrderId },
                {
                    razorpayPaymentId,
                    razorpaySignature,
                    status: 'completed'
                }
            );
            
            // Give user workshop access
            await User.findByIdAndUpdate(req.user.userId, {
                paymentStatus: 'completed',
                paymentId: razorpayPaymentId,
                workshopAccess: true
            });
            
            res.json({ message: 'Payment verified successfully' });
            console.log('✅ Payment verified:', razorpayPaymentId);
        } else {
            res.status(400).json({ error: 'Invalid signature' });
        }
        
    } catch (error) {
        console.error('❌ Payment verification error:', error);
        res.status(500).json({ error: 'Payment verification failed' });
    }
});

// -------- UPDATE MODULE PROGRESS --------
app.post('/api/progress', authenticateToken, async (req, res) => {
    try {
        const { module, completed } = req.body;
        
        const user = await User.findById(req.user.userId);
        
        // Check if module already exists
        const existingModule = user.attendance.find(a => a.module === module);
        if (existingModule) {
            existingModule.completed = completed;
            existingModule.completedAt = new Date();
        } else {
            user.attendance.push({
                module,
                completed,
                completedAt: new Date()
            });
        }
        
        await user.save();
        
        // Check if all modules completed
        const totalModules = 4;
        const completedModules = user.attendance.filter(a => a.completed).length;
        
        if (completedModules === totalModules && !user.certificateIssued) {
            // Generate certificate
            const certificateId = `CERT-${Date.now()}-${user._id.toString().slice(-6)}`;
            const verificationCode = Math.random().toString(36).substring(2, 10).toUpperCase();
            
            const certificate = new Certificate({
                userId: user._id,
                certificateId,
                verificationCode,
                modulesCompleted: user.attendance.map(a => a.module)
            });
            
            await certificate.save();
            
            user.certificateIssued = true;
            user.certificateId = certificateId;
            await user.save();
            
            res.json({ 
                message: 'Progress updated', 
                certificateGenerated: true,
                certificateId 
            });
            
            console.log('🏆 Certificate generated:', certificateId);
        } else {
            res.json({ message: 'Progress updated' });
        }
        
    } catch (error) {
        console.error('❌ Progress update error:', error);
        res.status(500).json({ error: 'Failed to update progress' });
    }
});

// -------- GET CERTIFICATE --------
app.get('/api/certificate/:certificateId', async (req, res) => {
    try {
        const certificate = await Certificate.findOne({ 
            certificateId: req.params.certificateId 
        }).populate('userId', 'fullName email');
        
        if (!certificate) {
            return res.status(404).json({ error: 'Certificate not found' });
        }
        
        res.json(certificate);
    } catch (error) {
        console.error('❌ Certificate error:', error);
        res.status(500).json({ error: 'Failed to fetch certificate' });
    }
});

// -------- SERVE FRONTEND --------
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ============================================
// 8. START SERVER
// ============================================

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log('');
    console.log('🚀 ================================');
    console.log('🚀 SERVER STARTED SUCCESSFULLY!');
    console.log('🚀 ================================');
    console.log(`🌐 Server: http://localhost:${PORT}`);
    console.log(`📱 API: http://localhost:${PORT}/api`);
    console.log('🔥 Press Ctrl+C to stop');
    console.log('🚀 ================================');
    console.log('');
});