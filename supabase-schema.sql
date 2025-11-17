-- WhatsApp Bulk Messenger Database Schema
-- Run this SQL in your Supabase SQL Editor to set up the database

-- ============================================
-- 1. MESSAGE HISTORY TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS message_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contact_name TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    message_content TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'pending', 'scheduled')),
    error_message TEXT,
    sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_message_history_status ON message_history(status);
CREATE INDEX IF NOT EXISTS idx_message_history_sent_at ON message_history(sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_message_history_phone ON message_history(phone_number);
CREATE INDEX IF NOT EXISTS idx_message_history_contact ON message_history(contact_name);

-- ============================================
-- 2. SCHEDULED MESSAGES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS scheduled_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_template TEXT NOT NULL,
    scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'cancelled', 'failed')),
    contacts JSONB NOT NULL,
    delay_ms INTEGER NOT NULL DEFAULT 2000,
    has_image BOOLEAN DEFAULT FALSE,
    image_path TEXT,
    recipient_count INTEGER NOT NULL,
    sent_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    executed_at TIMESTAMP WITH TIME ZONE
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_scheduled_messages_status ON scheduled_messages(status);
CREATE INDEX IF NOT EXISTS idx_scheduled_messages_scheduled_time ON scheduled_messages(scheduled_time);
CREATE INDEX IF NOT EXISTS idx_scheduled_messages_created_at ON scheduled_messages(created_at DESC);

-- ============================================
-- 3. CAMPAIGN STATISTICS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS campaign_statistics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_name TEXT,
    total_messages INTEGER NOT NULL DEFAULT 0,
    successful_messages INTEGER NOT NULL DEFAULT 0,
    failed_messages INTEGER NOT NULL DEFAULT 0,
    success_rate NUMERIC(5,2),
    start_time TIMESTAMP WITH TIME ZONE,
    end_time TIMESTAMP WITH TIME ZONE,
    duration_seconds INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add index
CREATE INDEX IF NOT EXISTS idx_campaign_stats_created_at ON campaign_statistics(created_at DESC);

-- ============================================
-- 4. TIMING GROUPS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS timing_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheduled_message_id UUID REFERENCES scheduled_messages(id) ON DELETE CASCADE,
    group_name TEXT NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    message_count INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add index
CREATE INDEX IF NOT EXISTS idx_timing_groups_scheduled_msg ON timing_groups(scheduled_message_id);

-- ============================================
-- 5. CONTACT LISTS TABLE (Optional - for managing contacts)
-- ============================================
CREATE TABLE IF NOT EXISTS contact_lists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    list_name TEXT NOT NULL,
    description TEXT,
    contacts JSONB NOT NULL,
    total_contacts INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add index
CREATE INDEX IF NOT EXISTS idx_contact_lists_created_at ON contact_lists(created_at DESC);

-- ============================================
-- 6. FUNCTIONS & TRIGGERS
-- ============================================

-- Function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_message_history_updated_at
    BEFORE UPDATE ON message_history
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scheduled_messages_updated_at
    BEFORE UPDATE ON scheduled_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_contact_lists_updated_at
    BEFORE UPDATE ON contact_lists
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate success rate
CREATE OR REPLACE FUNCTION calculate_success_rate(successful INTEGER, total INTEGER)
RETURNS NUMERIC AS $$
BEGIN
    IF total = 0 THEN
        RETURN 0;
    END IF;
    RETURN ROUND((successful::NUMERIC / total::NUMERIC) * 100, 2);
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 7. ROW LEVEL SECURITY (RLS) - Optional
-- ============================================
-- Enable RLS on tables
ALTER TABLE message_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheduled_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE timing_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_lists ENABLE ROW LEVEL SECURITY;

-- Create policies (Allow all operations for service role)
CREATE POLICY "Enable all operations for service role" ON message_history
    FOR ALL USING (true);

CREATE POLICY "Enable all operations for service role" ON scheduled_messages
    FOR ALL USING (true);

CREATE POLICY "Enable all operations for service role" ON campaign_statistics
    FOR ALL USING (true);

CREATE POLICY "Enable all operations for service role" ON timing_groups
    FOR ALL USING (true);

CREATE POLICY "Enable all operations for service role" ON contact_lists
    FOR ALL USING (true);

-- ============================================
-- 8. HELPFUL VIEWS
-- ============================================

-- View for recent message history with statistics
CREATE OR REPLACE VIEW recent_messages_view AS
SELECT 
    id,
    contact_name,
    phone_number,
    message_content,
    status,
    error_message,
    sent_at,
    DATE_TRUNC('day', sent_at) as sent_date
FROM message_history
ORDER BY sent_at DESC
LIMIT 1000;

-- View for daily statistics
CREATE OR REPLACE VIEW daily_statistics_view AS
SELECT 
    DATE(sent_at) as date,
    COUNT(*) as total_messages,
    COUNT(*) FILTER (WHERE status = 'success') as successful,
    COUNT(*) FILTER (WHERE status = 'failed') as failed,
    ROUND(
        (COUNT(*) FILTER (WHERE status = 'success')::NUMERIC / COUNT(*)::NUMERIC) * 100, 
        2
    ) as success_rate
FROM message_history
GROUP BY DATE(sent_at)
ORDER BY date DESC;

-- View for scheduled messages with details
CREATE OR REPLACE VIEW scheduled_messages_details AS
SELECT 
    sm.id,
    sm.message_template,
    sm.scheduled_time,
    sm.status,
    sm.recipient_count,
    sm.sent_count,
    sm.failed_count,
    sm.created_at,
    (sm.scheduled_time - NOW()) as time_until_execution,
    ARRAY_AGG(
        json_build_object(
            'group_name', tg.group_name,
            'start_time', tg.start_time,
            'end_time', tg.end_time,
            'message_count', tg.message_count
        )
    ) as timing_groups
FROM scheduled_messages sm
LEFT JOIN timing_groups tg ON sm.id = tg.scheduled_message_id
GROUP BY sm.id, sm.message_template, sm.scheduled_time, sm.status, 
         sm.recipient_count, sm.sent_count, sm.failed_count, sm.created_at
ORDER BY sm.scheduled_time;

-- ============================================
-- 9. SAMPLE DATA (Optional - for testing)
-- ============================================
-- Uncomment to insert sample data

/*
INSERT INTO message_history (contact_name, phone_number, message_content, status)
VALUES 
    ('John Doe', '923001234567', 'Hello John, this is a test message!', 'success'),
    ('Jane Smith', '1234567890', 'Hello Jane, welcome to our service!', 'success'),
    ('Test User', '919876543210', 'Hello Test User, testing failed message', 'failed');
*/

-- ============================================
-- 10. USEFUL QUERIES
-- ============================================

-- Get statistics for today
-- SELECT * FROM daily_statistics_view WHERE date = CURRENT_DATE;

-- Get all failed messages
-- SELECT * FROM message_history WHERE status = 'failed' ORDER BY sent_at DESC;

-- Get pending scheduled messages
-- SELECT * FROM scheduled_messages WHERE status = 'pending' AND scheduled_time > NOW();

-- Count messages by status
-- SELECT status, COUNT(*) FROM message_history GROUP BY status;

-- Get success rate for last 7 days
-- SELECT 
--     date,
--     total_messages,
--     success_rate
-- FROM daily_statistics_view
-- WHERE date >= CURRENT_DATE - INTERVAL '7 days'
-- ORDER BY date DESC;

-- ============================================
-- SETUP COMPLETE!
-- ============================================
-- Your database is now ready to use with the WhatsApp Bulk Messenger application.
-- The application will automatically connect using the credentials in your .env file.

