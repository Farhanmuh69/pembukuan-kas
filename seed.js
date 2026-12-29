import dns from 'node:dns';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from './models.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

const { MONGO_URL, OWNER_USERNAME: username, OWNER_PASSWORD: pw } = process.env;
await mongoose.connect(MONGO_URL);
await User.updateOne({ username }, { nama: 'Owner', role: 'owner', aktif: true, passwordHash: await bcrypt.hash(pw, 10) }, { upsert: true });
console.log('Akun owner siap:', username);
await mongoose.disconnect();