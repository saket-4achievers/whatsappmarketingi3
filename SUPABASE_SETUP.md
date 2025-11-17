# 🗄️ Supabase Integration Setup Guide

## Overview
Your WhatsApp Bulk Messenger now uses **Supabase** as the cloud database backend for:
- ✅ Message history tracking
- ✅ Scheduled messages management
- ✅ Campaign statistics
- ✅ Contact lists storage
- ✅ Real-time data synchronization

---

## 📋 Prerequisites

- ✅ Supabase account (free tier available)
- ✅ Active Supabase project
- ✅ Project credentials (URL and API keys)

---

## 🚀 Quick Setup (3 Steps)

### Step 1: Configure Environment Variables ✅

The `.env` file has already been created with your credentials:

```env
SUPABASE_URL=https://zvedwmikoqvrhairzrpsj.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Step 2: Create Database Tables 🗄️

1. **Open Supabase Dashboard**
   - Go to: https://supabase.com/dashboard
   - Select your project: `zvedwmikoqvrhairzrpsj`

2. **Navigate to SQL Editor**
   - Click on "SQL Editor" in the left sidebar
   - Or go to: https://supabase.com/dashboard/project/zvedwmikoqvrhairzrpsj/sql

3. **Run the Schema**
   - Click "New Query"
   - Open the file: `supabase-schema.sql`
   - Copy ALL the SQL content
   - Paste it into the SQL Editor
   - Click "Run" or press `Ctrl+Enter`

4. **Verify Tables Created**
   - Go to "Table Editor" in the sidebar
   - You should see these tables:
     - ✅ `message_history`
     - ✅ `scheduled_messages`
     - ✅ `campaign_statistics`
     - ✅ `timing_groups`
     - ✅ `contact_lists`

### Step 3: Start the Application 🎉

```bash
npm start
```

You should see:
```
✅ Supabase connected successfully!
Server is running on port 3000
```

---

## 📊 Database Schema Overview

### 1. **message_history** Table
Stores all sent messages with status tracking.

**Columns:**
- `id` - UUID primary key
- `contact_name` - TEXT (contact's name)
- `phone_number` - TEXT (phone with country code)
- `message_content` - TEXT (message body)
- `status` - TEXT (success/failed/pending/scheduled)
- `error_message` - TEXT (error details if failed)
- `sent_at` - TIMESTAMP (when message was sent)
- `created_at` - TIMESTAMP (record creation time)
- `updated_at` - TIMESTAMP (last update time)

**Indexes:**
- Status, sent date, phone, contact name

### 2. **scheduled_messages** Table
Manages scheduled bulk message campaigns.

**Columns:**
- `id` - UUID primary key
- `message_template` - TEXT (template with {{name}})
- `scheduled_time` - TIMESTAMP (when to send)
- `status` - TEXT (pending/executing/completed/cancelled/failed)
- `contacts` - JSONB (array of contact objects)
- `delay_ms` - INTEGER (delay between messages)
- `has_image` - BOOLEAN (whether image attached)
- `image_path` - TEXT (path to image file)
- `recipient_count` - INTEGER (total recipients)
- `sent_count` - INTEGER (successfully sent)
- `failed_count` - INTEGER (failed sends)
- `created_at`, `updated_at`, `executed_at` - TIMESTAMPS

### 3. **campaign_statistics** Table
Tracks campaign performance metrics.

**Columns:**
- `id` - UUID primary key
- `campaign_name` - TEXT
- `total_messages`, `successful_messages`, `failed_messages` - INTEGER
- `success_rate` - NUMERIC(5,2) (percentage)
- `start_time`, `end_time` - TIMESTAMPS
- `duration_seconds` - INTEGER

### 4. **timing_groups** Table
Stores time group configurations for scheduled messages.

**Columns:**
- `id` - UUID primary key
- `scheduled_message_id` - UUID (foreign key)
- `group_name` - TEXT
- `start_time`, `end_time` - TIME
- `message_count` - INTEGER

### 5. **contact_lists** Table (Optional)
Save and reuse contact lists.

**Columns:**
- `id` - UUID primary key
- `list_name` - TEXT
- `description` - TEXT
- `contacts` - JSONB (array of contacts)
- `total_contacts` - INTEGER

---

## 🔐 Security Features

### Row Level Security (RLS)
All tables have RLS enabled with policies allowing full access via service role.

### API Keys
- **Anon Key**: Used for client-side operations (read-only)
- **Service Role Key**: Used for server-side operations (full access)

**⚠️ Important**: Never expose the service role key in client-side code!

---

## 📈 Helpful Views

### 1. **recent_messages_view**
Shows last 1000 messages with details.

```sql
SELECT * FROM recent_messages_view;
```

### 2. **daily_statistics_view**
Daily breakdown of message statistics.

```sql
SELECT * FROM daily_statistics_view 
WHERE date >= CURRENT_DATE - INTERVAL '7 days';
```

### 3. **scheduled_messages_details**
Scheduled messages with timing groups.

```sql
SELECT * FROM scheduled_messages_details 
WHERE status = 'pending';
```

---

## 🛠️ Useful SQL Queries

### Get Today's Statistics
```sql
SELECT 
    COUNT(*) as total,
    COUNT(*) FILTER (WHERE status = 'success') as successful,
    COUNT(*) FILTER (WHERE status = 'failed') as failed,
    ROUND((COUNT(*) FILTER (WHERE status = 'success')::NUMERIC / COUNT(*)::NUMERIC) * 100, 2) as success_rate
FROM message_history
WHERE DATE(sent_at) = CURRENT_DATE;
```

### Get Failed Messages
```sql
SELECT 
    contact_name,
    phone_number,
    message_content,
    error_message,
    sent_at
FROM message_history
WHERE status = 'failed'
ORDER BY sent_at DESC
LIMIT 50;
```

### Get Pending Scheduled Messages
```sql
SELECT 
    id,
    message_template,
    scheduled_time,
    recipient_count,
    (scheduled_time - NOW()) as time_until_send
FROM scheduled_messages
WHERE status = 'pending' 
AND scheduled_time > NOW()
ORDER BY scheduled_time;
```

### Campaign Performance Analysis
```sql
SELECT 
    DATE(sent_at) as date,
    COUNT(*) as total_messages,
    COUNT(*) FILTER (WHERE status = 'success') as successful,
    ROUND((COUNT(*) FILTER (WHERE status = 'success')::NUMERIC / COUNT(*)::NUMERIC) * 100, 2) as success_rate
FROM message_history
GROUP BY DATE(sent_at)
ORDER BY date DESC
LIMIT 30;
```

### Top Contacts by Message Count
```sql
SELECT 
    contact_name,
    phone_number,
    COUNT(*) as message_count,
    COUNT(*) FILTER (WHERE status = 'success') as successful,
    COUNT(*) FILTER (WHERE status = 'failed') as failed
FROM message_history
GROUP BY contact_name, phone_number
ORDER BY message_count DESC
LIMIT 20;
```

---

## 🔄 Data Migration (From File Storage)

If you have existing data in `data/message-history.json`, you can migrate it:

### Migration Steps:

1. **Read existing data**:
   ```javascript
   const oldData = JSON.parse(fs.readFileSync('data/message-history.json', 'utf8'));
   ```

2. **Transform and insert**:
   ```javascript
   for (const entry of oldData) {
       await supabaseService.saveMessageHistory({
           contact: entry.contact,
           phone: entry.phone,
           message: entry.message,
           status: entry.status,
           date: entry.date
       });
   }
   ```

3. **Verify migration**:
   ```sql
   SELECT COUNT(*) FROM message_history;
   ```

---

## 🚨 Troubleshooting

### Issue: "Supabase is not connected"
**Solutions:**
1. Check `.env` file exists with correct credentials
2. Verify Supabase project is active (not paused)
3. Run `supabase-schema.sql` in SQL Editor
4. Check internet connection

### Issue: "relation does not exist" error
**Solution:**
- Tables not created yet
- Run the full `supabase-schema.sql` script
- Verify in Table Editor that tables exist

### Issue: "permission denied for table"
**Solution:**
- Check you're using `SUPABASE_SERVICE_ROLE_KEY` in server
- Verify RLS policies are set up (run schema again)

### Issue: Connection timeout
**Solution:**
- Check Supabase project status
- Verify firewall/network settings
- Try pinging: `https://zvedwmikoqvrhairzrpsj.supabase.co`

### Issue: Data not appearing in dashboard
**Solution:**
- Refresh the page
- Check browser console for errors
- Verify API endpoint returns data: `http://localhost:3000/api/history`

---

## 📊 Monitoring & Analytics

### Supabase Dashboard Features:

1. **Table Editor**
   - View/Edit data directly
   - Run quick filters
   - Export data to CSV

2. **SQL Editor**
   - Write custom queries
   - Save frequent queries
   - Query performance metrics

3. **Database**
   - Monitor connections
   - View table sizes
   - Check indexes

4. **Logs**
   - API request logs
   - Error tracking
   - Performance monitoring

---

## ⚡ Performance Tips

### Indexes
All critical columns are indexed:
- ✅ Status fields
- ✅ Date/time fields
- ✅ Phone numbers
- ✅ Contact names

### Query Optimization
- Use filters in API calls instead of loading all data
- Limit results with `.limit()` 
- Use date ranges for better performance

### Data Retention
- Consider archiving old messages (> 6 months)
- Set up automated cleanup jobs
- Monitor table sizes in dashboard

---

## 🔒 Backup & Recovery

### Automatic Backups
Supabase automatically backs up your database:
- Daily backups (retained for 7 days on free tier)
- Point-in-time recovery available

### Manual Backup
Export data via SQL:
```sql
COPY message_history TO '/tmp/backup.csv' CSV HEADER;
```

Or use Supabase CLI:
```bash
supabase db dump > backup.sql
```

---

## 🆙 Upgrading

### To Enable Real-Time Features:

1. **Enable Realtime in Supabase**:
   - Go to Database → Replication
   - Enable realtime for tables

2. **Add realtime listener** (optional):
   ```javascript
   const channel = supabase
       .channel('message-updates')
       .on('postgres_changes', 
           { event: 'INSERT', schema: 'public', table: 'message_history' },
           (payload) => {
               console.log('New message:', payload.new);
           }
       )
       .subscribe();
   ```

---

## 📞 Support

### Supabase Resources:
- Documentation: https://supabase.com/docs
- Community: https://github.com/supabase/supabase/discussions
- Status Page: https://status.supabase.com

### Application Support:
- Check server console logs
- Review `supabaseService.js` for error messages
- Test connection: `npm start` and look for "✅ Supabase connected"

---

## 🎉 Benefits of Supabase Integration

✅ **Cloud Storage** - No local file management  
✅ **Real-time Sync** - Multiple devices can access same data  
✅ **Scalability** - Handle thousands of messages easily  
✅ **Backup & Recovery** - Automatic daily backups  
✅ **Advanced Queries** - SQL power for analytics  
✅ **Security** - Row Level Security & encryption  
✅ **Free Tier** - Up to 500MB database & 2GB bandwidth  
✅ **Dashboard** - Visual data management  

---

## 🚀 Next Steps

1. ✅ Complete Step 2 above (Run SQL schema)
2. ✅ Start the application
3. ✅ Send test messages and verify in Supabase dashboard
4. ✅ Explore the Table Editor to see real-time data
5. ✅ Try running custom SQL queries
6. ✅ Set up monitoring and alerts

---

**Your WhatsApp Bulk Messenger is now powered by Supabase! 🎉**

Enjoy professional-grade cloud database features with real-time synchronization, automatic backups, and powerful analytics capabilities.


