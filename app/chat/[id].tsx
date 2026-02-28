/*
 * Copyright (C) 2026 - SwapUDC Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Image, Alert, Modal } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../utils/supabase';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { Message } from '../../types';
import { sendNotification } from '../../utils/notifications';

export default function ChatScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const [messages, setMessages] = useState<Message[]>([]);
    const [conversation, setConversation] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [newMessage, setNewMessage] = useState('');
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { colors } = useAppTheme();
    const flatListRef = useRef<FlatList>(null);
    const [replyingTo, setReplyingTo] = useState<Message | null>(null);
    const [actionMenuMessage, setActionMenuMessage] = useState<Message | null>(null);

    const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

    useEffect(() => {
        loadData();

        // Subscribe to new messages
        const channel = supabase
            .channel(`chat_${id}`)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'messages',
                filter: `conversation_id=eq.${id}`
            }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    setMessages((prev: Message[]) => {
                        if (prev.some((m: Message) => m.id === payload.new.id)) return prev;
                        return [payload.new as Message, ...prev];
                    });
                } else if (payload.eventType === 'UPDATE') {
                    setMessages((prev: Message[]) =>
                        prev.map((m: Message) => m.id === payload.new.id ? { ...m, ...payload.new } : m)
                    );
                }
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [id]);

    async function loadData() {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;
            setCurrentUserId(session.user.id);

            // Fetch conversation with item and participant details
            const { data: conv, error: convError } = await supabase
                .from('conversations')
                .select(`
                    *,
                    products(title, image_url),
                    apartments(title, image_url),
                    buyer:profiles!conversations_buyer_id_fkey(display_name, avatar_url),
                    seller:profiles!conversations_seller_id_fkey(display_name, avatar_url)
                `)
                .eq('id', id)
                .single();

            if (convError) throw convError;

            const isBuyer = conv.buyer_id === session.user.id;
            const otherParticipant = isBuyer ? conv.seller : conv.buyer;
            const otherUserId = isBuyer ? conv.seller_id : conv.buyer_id;
            const item = conv.products || conv.apartments;

            setConversation({
                ...conv,
                other_participant: otherParticipant,
                other_user_id: otherUserId,
                item_title: item?.title,
                item_image: item?.image_url
            });

            // Fetch messages
            const { data: msgs, error: msgsError } = await supabase
                .from('messages')
                .select('*')
                .eq('conversation_id', id)
                .order('created_at', { ascending: false });

            if (msgsError) throw msgsError;

            // Enrich messages with replied_to data if needed (though client side mapping is easier)
            setMessages(msgs || []);
        } catch (e: any) {
            console.error('Error loading chat:', e.message);
            Alert.alert('Error', 'No se pudo cargar la conversación.');
        } finally {
            setLoading(false);
        }
    }

    async function pickMedia() {
        if (uploading) return;

        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images', 'videos'],
                allowsEditing: true,
                quality: 0.7,
            });

            if (result.canceled || !result.assets[0] || !currentUserId) return;

            setUploading(true);
            const asset = result.assets[0];
            const isVideo = asset.type === 'video';
            const ext = asset.uri.split('.').pop() ?? (isVideo ? 'mp4' : 'jpg');
            const filePath = `${currentUserId}/${id}/${Date.now()}.${ext}`;

            // Convert uri to array buffer for upload
            const response = await fetch(asset.uri);
            const blob = await response.blob();
            const arrayBuffer = await new Response(blob).arrayBuffer();

            const { error: uploadError } = await supabase.storage
                .from('chat_media')
                .upload(filePath, arrayBuffer, {
                    contentType: asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
                });

            if (uploadError) throw uploadError;

            const { data: { publicUrl } } = supabase.storage
                .from('chat_media')
                .getPublicUrl(filePath);

            const { error: msgError } = await supabase
                .from('messages')
                .insert({
                    conversation_id: id,
                    sender_id: currentUserId,
                    content: null,
                    image_url: isVideo ? null : publicUrl,
                    video_url: isVideo ? publicUrl : null
                });

            if (msgError) throw msgError;

            // Send push notification for media message
            if (conversation) {
                const recipientId = conversation.buyer_id === currentUserId
                    ? conversation.seller_id
                    : conversation.buyer_id;
                const senderName = conversation.buyer_id === currentUserId
                    ? conversation.buyer?.display_name
                    : conversation.seller?.display_name;
                sendNotification(
                    recipientId,
                    senderName || 'Nuevo mensaje',
                    isVideo ? 'Te ha enviado un vídeo' : 'Te ha enviado una foto',
                    { conversation_id: id }
                );
            }

        } catch (e: any) {
            console.error('Error uploading media:', e.message);
            Alert.alert('Error', 'No se pudo enviar el archivo. Asegúrate de que el bucket "chat_media" existe en Supabase y es público.');
        } finally {
            setUploading(false);
        }
    }

    async function sendMessage() {
        if (!newMessage.trim() || !currentUserId) return;

        const content = newMessage.trim();
        setNewMessage('');

        try {
            const { error } = await supabase
                .from('messages')
                .insert({
                    conversation_id: id,
                    sender_id: currentUserId,
                    content: content,
                    replied_to_id: replyingTo?.id || null
                });

            if (error) throw error;
            setReplyingTo(null);

            // Send push notification to the other participant
            if (conversation) {
                const recipientId = conversation.buyer_id === currentUserId
                    ? conversation.seller_id
                    : conversation.buyer_id;
                const senderName = conversation.buyer_id === currentUserId
                    ? conversation.buyer?.display_name
                    : conversation.seller?.display_name;
                sendNotification(
                    recipientId,
                    senderName || 'Nuevo mensaje',
                    content,
                    { conversation_id: id }
                );
            }
        } catch (e: any) {
            console.error('Error sending message:', e.message);
            Alert.alert('Error', 'No se pudo enviar el mensaje.');
            setNewMessage(content);
        }
    }

    async function toggleReaction(messageId: string, emoji: string) {
        if (!currentUserId) return;
        const msg = messages.find(m => m.id === messageId);
        if (!msg) return;

        const reactions = { ...(msg.reactions || {}) };
        const currentUsers = reactions[emoji] || [];

        if (currentUsers.includes(currentUserId)) {
            reactions[emoji] = currentUsers.filter(uid => uid !== currentUserId);
            if (reactions[emoji].length === 0) delete reactions[emoji];
        } else {
            reactions[emoji] = [...currentUsers, currentUserId];
        }

        try {
            const { error } = await supabase
                .from('messages')
                .update({ reactions })
                .eq('id', messageId);
            if (error) throw error;
        } catch (e: any) {
            console.error('Error toggling reaction:', e.message);
            Alert.alert('Error', 'No se pudo guardar la reacción. Inténtalo de nuevo.');
        }
    }

    function renderMessage({ item }: { item: Message }) {
        const isMine = item.sender_id === currentUserId;
        const repliedToMessage = item.replied_to_id ? messages.find(m => m.id === item.replied_to_id) : null;

        return (
            <View style={[styles.messageWrapper, isMine ? styles.myMessageWrapper : styles.theirMessageWrapper]}>
                <TouchableOpacity
                    activeOpacity={0.9}
                    onLongPress={() => setActionMenuMessage(item)}
                    style={[styles.bubble, isMine ? styles.myBubble : [styles.theirBubble, { backgroundColor: colors.card, borderColor: colors.border }]]}
                >
                    {repliedToMessage && (
                        <View style={[styles.replyBubblePreview, { backgroundColor: isMine ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }]}>
                            <Text style={[styles.replyAuthor, { color: isMine ? '#fff' : PRIMARY }]} numberOfLines={1}>
                                {repliedToMessage.sender_id === currentUserId ? 'Tú' : (conversation?.other_participant?.display_name || 'Usuario')}
                            </Text>
                            <Text style={[styles.replyText, { color: isMine ? '#eee' : '#666' }]} numberOfLines={1}>
                                {repliedToMessage.content || (repliedToMessage.image_url ? '📷 Foto' : '📹 Vídeo')}
                            </Text>
                        </View>
                    )}
                    {item.image_url && (
                        <Image
                            source={{ uri: item.image_url }}
                            style={styles.bubbleImage}
                            resizeMode="cover"
                        />
                    )}
                    {item.video_url && (
                        <View style={styles.videoPlaceholder}>
                            <FontAwesome name="play-circle" size={40} color={isMine ? "#fff" : PRIMARY} />
                            <Text style={[styles.videoText, { color: isMine ? "#fff" : PRIMARY }]}>Vídeo</Text>
                        </View>
                    )}
                    {item.content && (
                        <Text style={[styles.messageText, isMine ? styles.myMessageText : [styles.theirMessageText, { color: colors.text }]]}>
                            {item.content}
                        </Text>
                    )}
                    <View style={styles.messageFooter}>
                        <Text style={[styles.timeText, isMine ? styles.myTimeText : styles.theirTimeText]}>
                            {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                    </View>

                    {/* Reactions display */}
                    {item.reactions && Object.keys(item.reactions).length > 0 && (
                        <View style={[styles.reactionsRow, isMine ? styles.myReactionsRow : styles.theirReactionsRow]}>
                            {Object.entries(item.reactions).map(([emoji, users]) => (
                                <TouchableOpacity
                                    key={emoji}
                                    style={[styles.reactionChip, users.includes(currentUserId!) && styles.reactionChipActive]}
                                    onPress={() => toggleReaction(item.id, emoji)}
                                >
                                    <Text style={styles.reactionEmoji}>{emoji}</Text>
                                    <Text style={[styles.reactionCount, users.includes(currentUserId!) && styles.reactionCountActive]}>{users.length}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                </TouchableOpacity>
            </View>
        );
    }

    if (loading) {
        return (
            <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={PRIMARY} />
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={[styles.container, { backgroundColor: colors.background }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + 5, backgroundColor: colors.card, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <FontAwesome name="chevron-left" size={20} color={colors.text} />
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.headerProfileArea}
                    onPress={() => {
                        if (conversation?.other_user_id) {
                            router.push({ pathname: '/user/[id]', params: { id: conversation.other_user_id } });
                        }
                    }}
                >
                    {conversation?.other_participant?.avatar_url ? (
                        <Image source={{ uri: conversation.other_participant.avatar_url }} style={styles.headerAvatar} />
                    ) : (
                        <View style={[styles.headerAvatar, { backgroundColor: colors.border, justifyContent: 'center', alignItems: 'center' }]}>
                            <FontAwesome name="user" size={20} color={colors.textSecondary} />
                        </View>
                    )}
                    <View style={styles.headerUserText}>
                        <Text style={[styles.headerName, { color: colors.text }]} numberOfLines={1}>
                            {conversation?.other_participant?.display_name || 'Usuario'}
                        </Text>
                        <Text style={styles.viewProfileLabel}>Ver perfil</Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.headerItemInfo}
                    onPress={() => {
                        const itemId = conversation?.product_id || conversation?.apartment_id;
                        const type = conversation?.product_id ? 'product' : 'apartment';
                        if (itemId) router.push({ pathname: '/listing/[id]', params: { id: itemId, type } });
                    }}
                >
                    {conversation?.item_image && (
                        <Image source={{ uri: conversation.item_image }} style={styles.headerItemImage} />
                    )}
                </TouchableOpacity>
            </View>

            <FlatList
                ref={flatListRef}
                data={messages}
                renderItem={renderMessage}
                keyExtractor={(item) => item.id}
                inverted
                contentContainerStyle={styles.messageList}
                showsVerticalScrollIndicator={false}
            />

            {/* Reply Preview */}
            {replyingTo && (
                <View style={[styles.replyPreview, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
                    <View style={styles.replyPreviewLine} />
                    <View style={styles.replyPreviewContent}>
                        <Text style={[styles.replyPreviewAuthor, { color: PRIMARY }]} numberOfLines={1}>
                            Respondiendo a {replyingTo.sender_id === currentUserId ? 'ti misma' : (conversation?.other_participant?.display_name || 'Usuario')}
                        </Text>
                        <Text style={[styles.replyPreviewText, { color: colors.textSecondary }]} numberOfLines={1}>
                            {replyingTo.content || (replyingTo.image_url ? '📷 Foto' : '📹 Vídeo')}
                        </Text>
                    </View>
                    <TouchableOpacity onPress={() => setReplyingTo(null)} style={styles.replyPreviewClose}>
                        <FontAwesome name="times-circle" size={20} color="#ccc" />
                    </TouchableOpacity>
                </View>
            )}

            {/* Input */}
            <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 15), backgroundColor: colors.card, borderTopColor: colors.border }]}>
                <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text }]}
                    placeholder="Escribe un mensaje..."
                    placeholderTextColor={colors.placeholder}
                    value={newMessage}
                    onChangeText={setNewMessage}
                    multiline
                />

                {newMessage.trim().length === 0 ? (
                    uploading ? (
                        <View style={styles.uploadingContainer}>
                            <ActivityIndicator size="small" color={PRIMARY} />
                        </View>
                    ) : (
                        <TouchableOpacity
                            style={styles.sendBtn}
                            onPress={pickMedia}
                        >
                            <FontAwesome name="plus" size={18} color="#fff" />
                        </TouchableOpacity>
                    )
                ) : (
                    <TouchableOpacity
                        style={styles.sendBtn}
                        onPress={sendMessage}
                    >
                        <FontAwesome name="send" size={16} color="#fff" />
                    </TouchableOpacity>
                )}
            </View>

            {/* Action Menu Modal */}
            <Modal visible={!!actionMenuMessage} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.menuOverlay}
                    activeOpacity={1}
                    onPress={() => setActionMenuMessage(null)}
                >
                    <View style={[styles.menuContent, { backgroundColor: colors.card }]}>
                        <View style={styles.emojiRow}>
                            {EMOJIS.map(emoji => (
                                <TouchableOpacity
                                    key={emoji}
                                    style={styles.emojiBtn}
                                    onPress={() => {
                                        toggleReaction(actionMenuMessage!.id, emoji);
                                        setActionMenuMessage(null);
                                    }}
                                >
                                    <Text style={styles.emojiText}>{emoji}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <View style={styles.menuDivider} />
                        <TouchableOpacity
                            style={styles.menuItem}
                            onPress={() => {
                                setReplyingTo(actionMenuMessage);
                                setActionMenuMessage(null);
                            }}
                        >
                            <FontAwesome name="reply" size={18} color={colors.text} />
                            <Text style={[styles.menuItemText, { color: colors.text }]}>Responder</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    centered: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 15,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 2 },
    },
    backBtn: {
        padding: 8,
        marginRight: 5,
    },
    headerProfileArea: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    headerAvatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
    },
    headerUserText: {
        flex: 1,
    },
    headerName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#222',
        marginBottom: -1,
    },
    viewProfileLabel: {
        fontSize: 11,
        color: PRIMARY,
        fontWeight: '600',
    },
    headerItemInfo: {
        marginLeft: 10,
    },
    headerItemImage: {
        width: 38,
        height: 38,
        borderRadius: 8,
        backgroundColor: '#f0f0f0',
        borderWidth: 1,
        borderColor: '#eee',
    },
    messageList: {
        paddingHorizontal: 15,
        paddingVertical: 20,
    },
    messageWrapper: {
        marginBottom: 10,
        flexDirection: 'row',
    },
    myMessageWrapper: {
        justifyContent: 'flex-end',
    },
    theirMessageWrapper: {
        justifyContent: 'flex-start',
    },
    bubble: {
        maxWidth: '80%',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 18,
    },
    myBubble: {
        backgroundColor: PRIMARY,
        borderBottomRightRadius: 4,
    },
    theirBubble: {
        backgroundColor: '#fff',
        borderBottomLeftRadius: 4,
        borderWidth: 1,
        borderColor: '#eee',
    },
    bubbleImage: {
        width: 200,
        height: 150,
        borderRadius: 12,
        marginBottom: 5,
    },
    videoPlaceholder: {
        width: 200,
        height: 150,
        borderRadius: 12,
        backgroundColor: 'rgba(0,0,0,0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 5,
    },
    videoText: {
        marginTop: 5,
        fontSize: 12,
        fontWeight: 'bold',
    },
    messageText: {
        fontSize: 15,
        lineHeight: 20,
    },
    myMessageText: {
        color: '#fff',
    },
    theirMessageText: {
        color: '#333',
    },
    timeText: {
        fontSize: 10,
        marginTop: 4,
        alignSelf: 'flex-end',
    },
    myTimeText: {
        color: 'rgba(255,255,255,0.7)',
    },
    theirTimeText: {
        color: '#999',
    },
    inputContainer: {
        flexDirection: 'row',
        padding: 12,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#eee',
        alignItems: 'flex-end',
        gap: 10,
    },
    uploadingContainer: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    input: {
        flex: 1,
        backgroundColor: '#f5f5f5',
        borderRadius: 20,
        paddingHorizontal: 15,
        paddingTop: 8,
        paddingBottom: 8,
        fontSize: 15,
        maxHeight: 100,
        color: '#333',
    },
    sendBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendBtnDisabled: {
        backgroundColor: '#ccc',
    },

    // Replies & Reactions
    replyBubblePreview: {
        padding: 8,
        borderRadius: 8,
        marginBottom: 8,
        borderLeftWidth: 3,
        borderLeftColor: PRIMARY,
    },
    replyAuthor: {
        fontSize: 12,
        fontWeight: 'bold',
        marginBottom: 2,
    },
    replyText: {
        fontSize: 12,
        opacity: 0.8,
    },
    messageFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 4,
    },
    reactionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        position: 'absolute',
        bottom: -15,
        gap: 4,
        zIndex: 10,
    },
    myReactionsRow: {
        right: 0,
    },
    theirReactionsRow: {
        left: 0,
    },
    reactionChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#eee',
        gap: 2,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    reactionChipActive: {
        borderColor: PRIMARY,
        backgroundColor: PRIMARY + '10',
    },
    reactionEmoji: {
        fontSize: 12,
    },
    reactionCount: {
        fontSize: 10,
        fontWeight: 'bold',
        color: '#888',
    },
    reactionCountActive: {
        color: PRIMARY,
    },

    // Reply Preview Area
    replyPreview: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderTopWidth: 1,
    },
    replyPreviewLine: {
        width: 3,
        height: '100%',
        backgroundColor: PRIMARY,
        borderRadius: 2,
    },
    replyPreviewContent: {
        flex: 1,
        marginLeft: 10,
    },
    replyPreviewAuthor: {
        fontSize: 12,
        fontWeight: 'bold',
        marginBottom: 2,
    },
    replyPreviewText: {
        fontSize: 13,
    },
    replyPreviewClose: {
        padding: 5,
    },

    // Action Menu
    menuOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.3)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    menuContent: {
        width: '80%',
        borderRadius: 20,
        padding: 15,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 5,
    },
    emojiRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 10,
    },
    emojiBtn: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emojiText: {
        fontSize: 28,
    },
    menuDivider: {
        height: 1,
        backgroundColor: '#eee',
        marginVertical: 10,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        gap: 12,
    },
    menuItemText: {
        fontSize: 16,
        fontWeight: '500',
    },
});
