const mongoose = require('mongoose');

let connectionPromise = null;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (!process.env.MONGODB_URI) {
        console.error('MONGODB_URI is missing in environment variables');
        throw new Error('MONGODB_URI غير معرّف في متغيرات البيئة');
    }

    if (!connectionPromise) {
        connectionPromise = mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 8000,
            socketTimeoutMS: 30000,
            maxPoolSize: 10,
        }).then((connection) => {
            console.log(`MongoDB Connected: ${connection.connection.host}`);
            return connection;
        }).catch((error) => {
            connectionPromise = null;
            console.error('MongoDB connection error:', error.message);
            throw error;
        });
    }

    await connectionPromise;
};

module.exports = connectDB;