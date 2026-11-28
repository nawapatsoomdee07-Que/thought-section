// สร้าง JWT ทดสอบ (anon / service_role) จาก secret เดียวกับที่ทุกบริการใช้
const crypto = require('crypto');
const secret = process.argv[2];
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = role => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ role, iss: 'supabase', iat: 1700000000, exp: 2000000000 });
  return `${h}.${p}.${crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url')}`; };
console.log(`ANON=${sign('anon')}\nSERVICE=${sign('service_role')}`);
