"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Id } from "@/convex/_generated/dataModel";

export default function ChatRoomPage({ params }: { params: { roomId: string } }) {
  const roomId = params.roomId as Id<"chatRooms">;

  // Mock user ID - in production, get from auth context
  const currentUserId = "k97bsand9ernqjevvnfqcfsp557z1190" as Id<"users">; // Test buyer

  const [messageText, setMessageText] = useState("");
  const [showWarning, setShowWarning] = useState(false);
  const [warningMessage, setWarningMessage] = useState("");
  const [detectedKeywords, setDetectedKeywords] = useState<any[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const room = useQuery(api.chatRooms.getRoomById, { roomId });
  const messages = useQuery(api.messages.getMessages, {
    roomId,
    paginationOpts: { numItems: 50, cursor: null }
  });

  const checkMessage = useQuery(api.moderation.checkMessage, {
    text: messageText,
    language: "en", // Detect language in production
  });

  const sendMessage = useMutation(api.messages.sendMessage);
  const markAsRead = useMutation(api.messages.markAsRead);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async () => {
    if (!messageText.trim()) return;

    // Pre-send moderation check
    if (checkMessage?.detected) {
      setShowWarning(true);
      setWarningMessage(checkMessage.warningMessage || "");
      setDetectedKeywords(checkMessage.keywords || []);

      // Block high severity messages
      if (checkMessage.severity === "high") {
        return;
      }
    }

    try {
      await sendMessage({
        roomId,
        senderId: currentUserId,
        text: messageText,
        language: "en",
      });

      setMessageText("");
      setShowWarning(false);
      setDetectedKeywords([]);
    } catch (err) {
      console.error("Failed to send message:", err);
    }
  };

  const handleDismissWarning = () => {
    setShowWarning(false);
    setMessageText("");
    setDetectedKeywords([]);
  };

  if (room === undefined || messages === undefined) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (room === null) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-600">Chat room not found</p>
      </div>
    );
  }

  const isLocked = room.moderationStatus === "locked";
  const isClosed = room.status === "closed";

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Chat Room</h1>
            <p className="text-sm text-gray-600">
              {room.status === "active" ? "Active" : "Archived"}
              {isLocked && " · Locked by Admin"}
            </p>
          </div>
          {room.hasViolation && (
            <Badge variant="destructive">Flagged</Badge>
          )}
        </div>
      </div>

      {/* Warning Overlay */}
      {showWarning && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-4">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="font-semibold text-red-900 mb-1">
                ⚠️ Prohibited Content Detected
              </h3>
              <p className="text-sm text-red-800 mb-2">{warningMessage}</p>
              <div className="flex flex-wrap gap-2">
                {detectedKeywords.map((kw, idx) => (
                  <Badge key={idx} variant="destructive">
                    {kw.keyword} ({kw.category})
                  </Badge>
                ))}
              </div>
              <p className="text-xs text-red-700 mt-2">
                Price negotiation and contact exchange are prohibited. Violators will be suspended.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleDismissWarning}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.page.length === 0 ? (
          <div className="text-center text-gray-500 mt-8">
            <p>No messages yet. Start the conversation!</p>
          </div>
        ) : (
          messages.page.map((message) => {
            const isCurrentUser = message.senderId === currentUserId;

            return (
              <div
                key={message._id}
                className={`flex ${isCurrentUser ? "justify-end" : "justify-start"}`}
              >
                <Card
                  className={`max-w-[70%] p-3 ${
                    isCurrentUser ? "bg-blue-500 text-white" : "bg-white"
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-sm">{message.originalText}</p>
                    {message.translatedText && (
                      <p className={`text-xs ${isCurrentUser ? "text-blue-100" : "text-gray-500"}`}>
                        {message.translatedText}
                      </p>
                    )}
                    {message.wasEdited && (
                      <p className="text-xs italic opacity-70">edited</p>
                    )}
                  </div>
                </Card>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t px-6 py-4">
        {isLocked || isClosed ? (
          <div className="text-center text-gray-500 py-2">
            {isLocked ? "This chat has been locked by admin" : "This chat has been closed"}
          </div>
        ) : (
          <div className="flex gap-3">
            <Input
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
              placeholder="Type your message... (max 2000 characters)"
              maxLength={2000}
              disabled={showWarning && checkMessage?.severity === "high"}
            />
            <Button
              onClick={handleSendMessage}
              disabled={!messageText.trim() || (showWarning && checkMessage?.severity === "high")}
            >
              Send
            </Button>
          </div>
        )}
        <p className="text-xs text-gray-500 mt-2 text-center">
          Messages are auto-translated. Price negotiation is prohibited and monitored.
        </p>
      </div>
    </div>
  );
}
