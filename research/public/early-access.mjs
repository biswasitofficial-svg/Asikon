import {readFile, writeFile, mkdir, cp} from 'node:fs/promises';
import path from 'node:path';
const dir=path.dirname(new URL(import.meta.url).pathname);
const form='/research-data/early-access.html';
export function earlyAccessLanding(html){
 return html
  .replaceAll('download="Asikon.apk" ','')
  .replaceAll('href="/download/android"','href="'+form+'"')
  .replaceAll('href="#download"','href="'+form+'"')
  .replaceAll('Download latest APK','Request early access')
  .replaceAll('Download APK','Request early access')
  .replaceAll('Get app','Get early access')
  .replaceAll('সর্বশেষ APK','আর্লি অ্যাক্সেস নিন')
  .replaceAll('APK ডাউনলোড','আর্লি অ্যাক্সেস নিন')
  .replaceAll('অ্যাপ নিন','আর্লি অ্যাক্সেস নিন')
  .replaceAll('Not on the Play Store yet. Install the prototype and be one of our first users.','Access is currently invitation-only. Submit a request and our team will review it.')
  .replaceAll('The prototype is free. Install it and help shape Asikon.','Request free early access and help shape Asikon.')
  .replaceAll('প্লে স্টোরে এখনো আসেনি। প্রোটোটাইপটা ইনস্টল করে প্রথম দিকের ইউজার হয়ে যান।','অ্যাক্সেস এখন আমন্ত্রণের মাধ্যমে দেওয়া হবে। আবেদন জমা দিন।')
  .replaceAll('প্রোটোটাইপটা ফ্রি। ইনস্টল করুন, Asikon গড়তে সাহায্য করুন।','ফ্রি আর্লি অ্যাক্সেসের জন্য আবেদন করুন, Asikon গড়তে সাহায্য করুন।')
  .replaceAll('Android may ask you to allow installs from your browser.','No app download yet. Our team will contact you after reviewing your request.')
  .replaceAll('ইনস্টলের সময় ফোন হয়তো ব্রাউজার থেকে ইনস্টলের অনুমতি চাইবে।','এখন অ্যাপ ডাউনলোড নয়। আবেদন যাচাই করে আপনার সঙ্গে যোগাযোগ করা হবে।')
  .replaceAll('Scan with your phone to download the app.','Scan with your phone to open the research website.')
  .replaceAll('ফোন দিয়ে স্ক্যান করুন, অ্যাপ ডাউনলোড হয়ে যাবে।','ফোন দিয়ে স্ক্যান করে গবেষণার ওয়েবসাইট খুলুন।')
  .replaceAll('QR code to download the Asikon APK','QR code for the ASIKON research website')
  .replaceAll('src="/about-static/assets/download-qr.svg"','src="/research-data/research-home-qr.svg"');
}
export async function buildEarlyAccess(output) {
 const target=path.join(output,'research-data');
 await mkdir(target,{recursive:true});
 await cp(path.join(dir,'research-home-qr.svg'),path.join(target,'research-home-qr.svg'));
 await cp(path.join(dir,'early-access.html'),path.join(target,'early-access.html'));
}
