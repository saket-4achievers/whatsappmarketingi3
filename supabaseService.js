/**
 * Supabase Service
 * Handles all database operations for WhatsApp Bulk Messenger
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Missing Supabase credentials. Please check your .env file.');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

// Test connection
async function testConnection() {
    try {
        const { data, error } = await supabase
            .from('message_history')
            .select('count')
            .limit(1);
        
        if (error && error.code !== 'PGRST116') { // PGRST116 is "no rows returned"
            console.error('❌ Supabase connection test failed:', error.message);
            console.log('💡 Make sure you have run the supabase-schema.sql file in your Supabase SQL Editor');
            return false;
        }
        
        console.log('✅ Supabase connected successfully!');
        return true;
    } catch (error) {
        console.error('❌ Supabase connection error:', error.message);
        return false;
    }
}

// ============================================
// MESSAGE HISTORY OPERATIONS
// ============================================

/**
 * Save a message to history
 */
async function saveMessageHistory(entry) {
    try {
        const { data, error } = await supabase
            .from('message_history')
            .insert([{
                contact_name: entry.contact || 'Unknown',
                phone_number: entry.phone || '',
                message_content: entry.message || '',
                status: entry.status || 'unknown',
                error_message: entry.error || null,
                sent_at: entry.date || new Date().toISOString()
            }])
            .select();

        if (error) {
            console.error('Error saving message history:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data[0] };
    } catch (error) {
        console.error('Exception in saveMessageHistory:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get message history with optional filters
 */
async function getMessageHistory(filters = {}) {
    try {
        let query = supabase
            .from('message_history')
            .select('*')
            .order('sent_at', { ascending: false })
            .limit(filters.limit || 1000);

        // Apply filters
        if (filters.status && filters.status !== 'all') {
            query = query.eq('status', filters.status);
        }

        if (filters.dateFrom) {
            query = query.gte('sent_at', new Date(filters.dateFrom).toISOString());
        }

        if (filters.dateTo) {
            const dateTo = new Date(filters.dateTo);
            dateTo.setHours(23, 59, 59, 999);
            query = query.lte('sent_at', dateTo.toISOString());
        }

        if (filters.search) {
            query = query.or(`contact_name.ilike.%${filters.search}%,phone_number.ilike.%${filters.search}%`);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Error fetching message history:', error);
            return { success: false, error: error.message, history: [] };
        }

        // Transform to match frontend expectations
        const transformedData = data.map(item => ({
            id: item.id,
            date: item.sent_at,
            contact: item.contact_name,
            phone: item.phone_number,
            message: item.message_content,
            status: item.status,
            error: item.error_message
        }));

        return { success: true, history: transformedData };
    } catch (error) {
        console.error('Exception in getMessageHistory:', error);
        return { success: false, error: error.message, history: [] };
    }
}

/**
 * Clear all message history
 */
async function clearMessageHistory() {
    try {
        const { error } = await supabase
            .from('message_history')
            .delete()
            .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all

        if (error) {
            console.error('Error clearing message history:', error);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('Exception in clearMessageHistory:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get message statistics
 */
async function getMessageStatistics() {
    try {
        // Get total messages
        const { count: totalCount } = await supabase
            .from('message_history')
            .select('*', { count: 'exact', head: true });

        // Get successful messages
        const { count: successCount } = await supabase
            .from('message_history')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'success');

        // Get failed messages
        const { count: failedCount } = await supabase
            .from('message_history')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'failed');

        const total = totalCount || 0;
        const success = successCount || 0;
        const failed = failedCount || 0;
        const successRate = total > 0 ? Math.round((success / total) * 100) : 0;

        return {
            success: true,
            stats: {
                totalSent: total,
                successCount: success,
                failedCount: failed,
                successRate: successRate
            }
        };
    } catch (error) {
        console.error('Exception in getMessageStatistics:', error);
        return {
            success: false,
            error: error.message,
            stats: {
                totalSent: 0,
                successCount: 0,
                failedCount: 0,
                successRate: 0
            }
        };
    }
}

// ============================================
// SCHEDULED MESSAGES OPERATIONS
// ============================================

/**
 * Save a scheduled message
 */
async function saveScheduledMessage(scheduled) {
    try {
        const { data, error } = await supabase
            .from('scheduled_messages')
            .insert([{
                id: scheduled.id,
                message_template: scheduled.messageTemplate,
                scheduled_time: scheduled.scheduledTime,
                status: scheduled.status || 'pending',
                contacts: scheduled.contacts,
                delay_ms: scheduled.delay || 2000,
                has_image: scheduled.hasImage || false,
                image_path: scheduled.imagePath || null,
                recipient_count: scheduled.contacts.filter(c => c.selected !== false).length,
                sent_count: 0,
                failed_count: 0
            }])
            .select();

        if (error) {
            console.error('Error saving scheduled message:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data[0] };
    } catch (error) {
        console.error('Exception in saveScheduledMessage:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get all scheduled messages
 */
async function getScheduledMessages(statusFilter = 'pending') {
    try {
        let query = supabase
            .from('scheduled_messages')
            .select('*')
            .order('scheduled_time', { ascending: true });

        if (statusFilter && statusFilter !== 'all') {
            query = query.eq('status', statusFilter);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Error fetching scheduled messages:', error);
            return { success: false, error: error.message, scheduled: [] };
        }

        // Transform to match application format
        const transformedData = data.map(item => ({
            id: item.id,
            contacts: item.contacts,
            messageTemplate: item.message_template,
            scheduledTime: item.scheduled_time,
            delay: item.delay_ms,
            status: item.status,
            hasImage: item.has_image,
            imagePath: item.image_path,
            recipientCount: item.recipient_count,
            sentCount: item.sent_count,
            failedCount: item.failed_count,
            createdAt: item.created_at
        }));

        return { success: true, scheduled: transformedData };
    } catch (error) {
        console.error('Exception in getScheduledMessages:', error);
        return { success: false, error: error.message, scheduled: [] };
    }
}

/**
 * Update scheduled message status
 */
async function updateScheduledMessageStatus(id, status, stats = {}) {
    try {
        const updateData = { status };
        
        if (stats.sentCount !== undefined) updateData.sent_count = stats.sentCount;
        if (stats.failedCount !== undefined) updateData.failed_count = stats.failedCount;
        if (status === 'completed' || status === 'failed') {
            updateData.executed_at = new Date().toISOString();
        }

        const { data, error } = await supabase
            .from('scheduled_messages')
            .update(updateData)
            .eq('id', id)
            .select();

        if (error) {
            console.error('Error updating scheduled message:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data[0] };
    } catch (error) {
        console.error('Exception in updateScheduledMessageStatus:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Delete scheduled message
 */
async function deleteScheduledMessage(id) {
    try {
        const { error } = await supabase
            .from('scheduled_messages')
            .delete()
            .eq('id', id);

        if (error) {
            console.error('Error deleting scheduled message:', error);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('Exception in deleteScheduledMessage:', error);
        return { success: false, error: error.message };
    }
}

// ============================================
// TIMING GROUPS OPERATIONS
// ============================================

/**
 * Save timing groups for a scheduled message
 */
async function saveTimingGroups(scheduledMessageId, groups) {
    try {
        const timingGroups = groups.map(group => ({
            scheduled_message_id: scheduledMessageId,
            group_name: group.name || 'Group',
            start_time: group.startTime,
            end_time: group.endTime,
            message_count: group.messageCount
        }));

        const { data, error } = await supabase
            .from('timing_groups')
            .insert(timingGroups)
            .select();

        if (error) {
            console.error('Error saving timing groups:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data };
    } catch (error) {
        console.error('Exception in saveTimingGroups:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get timing groups for a scheduled message
 */
async function getTimingGroups(scheduledMessageId) {
    try {
        const { data, error } = await supabase
            .from('timing_groups')
            .select('*')
            .eq('scheduled_message_id', scheduledMessageId)
            .order('start_time', { ascending: true });

        if (error) {
            console.error('Error fetching timing groups:', error);
            return { success: false, error: error.message, groups: [] };
        }

        return { success: true, groups: data };
    } catch (error) {
        console.error('Exception in getTimingGroups:', error);
        return { success: false, error: error.message, groups: [] };
    }
}

// ============================================
// CONTACT LISTS OPERATIONS (Optional)
// ============================================

/**
 * Save contact list
 */
async function saveContactList(listName, contacts, description = '') {
    try {
        const { data, error } = await supabase
            .from('contact_lists')
            .insert([{
                list_name: listName,
                description: description,
                contacts: contacts,
                total_contacts: contacts.length
            }])
            .select();

        if (error) {
            console.error('Error saving contact list:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data[0] };
    } catch (error) {
        console.error('Exception in saveContactList:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get all contact lists
 */
async function getContactLists() {
    try {
        const { data, error } = await supabase
            .from('contact_lists')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching contact lists:', error);
            return { success: false, error: error.message, lists: [] };
        }

        return { success: true, lists: data };
    } catch (error) {
        console.error('Exception in getContactLists:', error);
        return { success: false, error: error.message, lists: [] };
    }
}

// ============================================
// CAMPAIGN STATISTICS
// ============================================

/**
 * Save campaign statistics
 */
async function saveCampaignStatistics(stats) {
    try {
        const { data, error } = await supabase
            .from('campaign_statistics')
            .insert([{
                campaign_name: stats.name || 'Unnamed Campaign',
                total_messages: stats.total || 0,
                successful_messages: stats.success || 0,
                failed_messages: stats.failed || 0,
                success_rate: stats.successRate || 0,
                start_time: stats.startTime,
                end_time: stats.endTime,
                duration_seconds: stats.duration
            }])
            .select();

        if (error) {
            console.error('Error saving campaign statistics:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data[0] };
    } catch (error) {
        console.error('Exception in saveCampaignStatistics:', error);
        return { success: false, error: error.message };
    }
}

// Export all functions
module.exports = {
    supabase,
    testConnection,
    
    // Message History
    saveMessageHistory,
    getMessageHistory,
    clearMessageHistory,
    getMessageStatistics,
    
    // Scheduled Messages
    saveScheduledMessage,
    getScheduledMessages,
    updateScheduledMessageStatus,
    deleteScheduledMessage,
    
    // Timing Groups
    saveTimingGroups,
    getTimingGroups,
    
    // Contact Lists
    saveContactList,
    getContactLists,
    
    // Campaign Statistics
    saveCampaignStatistics
};


