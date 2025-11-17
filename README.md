# 📱 WhatsApp Bulk Messenger

A powerful web application to send bulk WhatsApp messages via CSV files. Built with Node.js, Express, and WhatsApp Web.js.

## ✨ Features

### Core Features
- 🔐 **WhatsApp QR Code Login** - Fast, secure authentication via QR code scanning
- 📨 **Single Message Sending** - Send individual messages to any number
- 📤 **Bulk Messaging via CSV** - Upload CSV files to send messages to multiple contacts
- 📷 **Image Attachments** - Attach images to your bulk messages (JPG, PNG, GIF)
- 🏷️ **Message Personalization** - Use `{{name}}` placeholder for dynamic messages

### Advanced Contact Management
- 📋 **Interactive Contacts Table** - Review and edit contacts before sending
- ✅ **Bulk Actions** - Select all, deselect all, delete selected contacts
- ✏️ **Editable Fields** - Click to edit names and phone numbers inline
- 🗑️ **Individual Delete** - Remove unwanted contacts one by one
- 🧹 **Auto Phone Formatting** - Removes spaces and special characters automatically
- 📊 **Live Statistics** - See total contacts and selected count in real-time

### Powerful Sender Options
- ⏱️ **Custom Delays** - Adjust delay between messages (1-10 seconds)
- 👀 **Live Preview** - See how messages will look before sending
- 📸 **Image Preview** - Preview attached images before sending
- 🔄 **Real-time Progress** - Live updates showing current contact being processed
- ✅ **Confirmation Dialog** - Review settings before sending

### UI & Experience
- 🎨 **Modern Beautiful UI** - Gradient design with smooth animations
- 📱 **Fully Responsive** - Works great on desktop, tablet, and mobile
- 💾 **Session Persistence** - Stay logged in even after server restart
- 🚀 **Fast Performance** - Optimized QR code generation and rendering

## 🚀 Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- A phone with WhatsApp installed

### Installation

1. **Install dependencies:**
```bash
npm install
```

2. **Start the server:**
```bash
npm start
```

Or for development with auto-reload:
```bash
npm run dev
```

3. **Open your browser:**
Navigate to `http://localhost:3000`

## 📖 How to Use

### Step 1: Login to WhatsApp

1. Open the application in your browser
2. Wait for the QR code to appear
3. Open WhatsApp on your phone
4. Go to **Settings** → **Linked Devices** → **Link a Device**
5. Scan the QR code displayed on the screen
6. Wait for the connection to establish

### Step 2: Send Single Message

1. Once connected, go to the "Send Single Message" section
2. Enter the phone number with country code (e.g., `923001234567`)
3. Type your message
4. Click "Send Message"

### Step 3: Send Bulk Messages via CSV

1. **Prepare your CSV file:**

```csv
name,phone
John Doe,923001234567
Jane Smith,1234567890
Ahmed Khan,919876543210
```

2. **Upload and Review:**
   - Click on the file upload area or drag and drop your CSV file
   - Review the contacts table showing all names and phone numbers
   - Phone numbers are automatically cleaned (spaces removed)

3. **Use Bulk Actions:**
   - ✓ **Select All** - Select all contacts
   - ✗ **Deselect All** - Deselect all contacts
   - 🗑️ **Delete Selected** - Remove selected contacts
   - Click individual checkboxes to select/deselect specific contacts
   - Click on names or phone numbers to edit them inline
   - Click "Delete" button on any row to remove that contact

4. **Compose Your Message:**
   - Write a message template using `{{name}}` for personalization
   - Example: `Hello {{name}}, welcome to our service!`
   - See live preview showing how the message will look

5. **Advanced Options:**
   - 📷 **Attach Image** - Upload an image to send with all messages (optional)
   - ⏱️ **Custom Delay** - Set delay between messages (default: 2000ms)
   - 👀 **Preview** - See exactly how your message will appear

6. **Send:**
   - Click "Send Bulk Messages"
   - Review the confirmation dialog
   - Monitor real-time progress showing current contact
   - View detailed results showing success/failure for each message

## 📋 CSV File Format

Your CSV file must have the following columns:

| Column | Description | Required |
|--------|-------------|----------|
| `name` | Contact name (first column) | Yes |
| `phone` or `number` | Phone number with country code (without +) | Yes |

### CSV Example

```csv
name,phone
John Doe,923001234567
Jane Smith,1234567890
Ahmed Khan,919876543210
Sarah Wilson,447700900123
```

### Message Template with Personalization

After uploading your CSV, you can write a custom message template:

```
Hello {{name}}, this is a personalized message just for you!
```

The `{{name}}` placeholder will be automatically replaced with each contact's name:
- John Doe receives: "Hello John Doe, this is a personalized message just for you!"
- Jane Smith receives: "Hello Jane Smith, this is a personalized message just for you!"

**Important Notes:**
- Phone numbers should include country code
- Do not include the "+" symbol
- Phone numbers are automatically cleaned (spaces and special characters removed)
- Use `{{name}}` in your message template for personalization
- CSV file max size: 10MB
- Image file max size: 10MB

## 🎯 Advanced Features Guide

### Bulk Actions

The contacts table provides powerful bulk actions:

```
✓ Select All     - Select all contacts at once
✗ Deselect All   - Deselect all contacts
🗑️ Delete Selected - Remove all selected contacts
```

**Individual Actions:**
- Click checkbox to select/deselect individual contacts
- Click on a name to edit it
- Click on a phone number to edit it
- Click "Delete" button to remove a single contact

### Message Personalization

Use placeholders to personalize each message:

```
Hello {{name}}, thank you for joining our community!
```

**Becomes:**
- For John Doe: "Hello John Doe, thank you for joining our community!"
- For Jane Smith: "Hello Jane Smith, thank you for joining our community!"

### Sending Images with Messages

1. Write your message template
2. Click "Attach Image" in Advanced Options
3. Select an image (JPG, PNG, GIF - max 10MB)
4. Preview the image before sending
5. The image will be sent with your message as caption to all selected contacts

### Custom Message Delays

**Why adjust delays?**
- Avoid WhatsApp spam detection
- Appear more natural
- Reduce risk of temporary bans

**Recommended Settings:**
- **Fast:** 1000-2000ms (1-2 seconds) - Use for small lists
- **Normal:** 2000-3000ms (2-3 seconds) - Recommended for most cases
- **Safe:** 4000-5000ms (4-5 seconds) - Use for large lists or important campaigns
- **Very Safe:** 7000-10000ms (7-10 seconds) - Maximum safety

### Live Message Preview

As you type your message template, see a real-time preview showing:
- How the message will look with actual contact names
- Preview uses the first selected contact
- Updates instantly as you type

## 🔧 Configuration

### Port Configuration

By default, the server runs on port 3000. You can change this by setting the `PORT` environment variable:

```bash
PORT=8080 npm start
```

### Message Delay

To avoid spam detection, there's a 2-second delay between bulk messages. You can adjust this in `server.js`:

```javascript
// Line in server.js
await new Promise(resolve => setTimeout(resolve, 2000)); // Change 2000 to your desired milliseconds
```

## 📁 Project Structure

```
whatsapp-bulk-messenger/
├── server.js           # Main server file with Express and WhatsApp logic
├── package.json        # Dependencies and scripts
├── public/            
│   └── index.html     # Frontend UI
├── uploads/           # Temporary CSV file storage
├── .wwebjs_auth/      # WhatsApp session data (auto-generated)
├── sample.csv         # Sample CSV file
└── README.md          # This file
```

## 🛠️ API Endpoints

### GET `/api/status`
Check if WhatsApp client is ready

**Response:**
```json
{
  "ready": true,
  "hasQR": false
}
```

### POST `/api/send-message`
Send a single message

**Request Body:**
```json
{
  "number": "923001234567",
  "message": "Hello from WhatsApp!"
}
```

### POST `/api/send-bulk`
Send bulk messages via CSV file upload

**Request:** multipart/form-data with `csvfile` field

**Response:**
```json
{
  "success": true,
  "message": "Bulk messaging completed",
  "results": {
    "total": 10,
    "success": 9,
    "failed": 1,
    "details": [...]
  }
}
```

### POST `/api/logout`
Logout from WhatsApp

### GET `/api/info`
Get WhatsApp account information

## 🔌 Socket.IO Events

### Client → Server
- No custom events (connection handled automatically)

### Server → Client
- `qr` - QR code data for scanning
- `ready` - WhatsApp client is connected and ready
- `status` - Status updates
- `loading` - Loading progress during initialization
- `bulk_progress` - Real-time progress during bulk messaging

## ⚠️ Important Notes

### Rate Limiting
- WhatsApp may temporarily ban accounts that send too many messages
- A 2-second delay is implemented between messages to reduce risk
- Use responsibly and avoid sending spam

### Phone Number Format
- Always include country code
- Do not include '+' symbol
- Example: `923001234567` (Pakistan), `1234567890` (US)

### Session Management
- Session data is stored in `.wwebjs_auth` folder
- You'll stay logged in even after server restart
- To force logout, delete the `.wwebjs_auth` folder or use the Logout button

### Security
- Do not expose this application to the public internet without proper authentication
- Keep your session data secure
- Do not share your QR code with anyone

## 🐛 Troubleshooting

### QR Code not appearing
- Clear the `.wwebjs_auth` folder
- Restart the server
- Make sure you have a stable internet connection

### Messages not sending
- Verify phone numbers include country code
- Check WhatsApp connection status
- Ensure the recipient number exists on WhatsApp
- Check console logs for detailed error messages

### "WhatsApp client is not ready" error
- Wait for the QR code scan to complete
- Ensure you see the green "Connected" status
- Refresh the page if the connection seems stuck

### CSV Upload Issues
- Verify CSV format matches the example
- Ensure column names are exactly `phone` and `message`
- Check file size is under 5MB
- Remove any special characters that might break CSV parsing

## 🔒 Security Considerations

1. **Authentication** - Add user authentication if deploying to production
2. **Rate Limiting** - Implement rate limiting on API endpoints
3. **Input Validation** - All inputs are validated, but add more checks as needed
4. **HTTPS** - Use HTTPS in production
5. **Environment Variables** - Store sensitive configuration in .env file

## 📝 License

MIT License - Feel free to use this project for personal or commercial purposes.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## ⚡ Performance Tips

1. **Large CSV Files**: For files with thousands of contacts, consider splitting them into smaller batches
2. **Server Resources**: Ensure adequate RAM and CPU for Puppeteer/Chromium
3. **Network**: Stable internet connection is crucial for WhatsApp Web API

## 📞 Support

If you encounter any issues or have questions:
1. Check the Troubleshooting section above
2. Review console logs for error messages
3. Ensure all dependencies are correctly installed
4. Try clearing the `.wwebjs_auth` folder and re-authenticating

## 🎉 Credits

Built with:
- [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) - WhatsApp Web API
- [Express](https://expressjs.com/) - Web framework
- [Socket.IO](https://socket.io/) - Real-time communication
- [QRCode](https://www.npmjs.com/package/qrcode) - QR code generation

---

**Disclaimer**: This tool is for educational and legitimate business purposes only. Do not use it for spamming or any activity that violates WhatsApp's Terms of Service.

"# saketwhatsapp" 
#   s a k e t w h a t s a p p  
 