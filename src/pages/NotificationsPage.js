import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { db } from "../firebase";
import { doc, updateDoc, onSnapshot } from "firebase/firestore";
import "./NotificationsPage.css";

// Notification type icons and colors
const NOTIFICATION_TYPES = {
    approval: {
        icon: "✓",
        color: "success",
        bgClass: "notif-success",
        label: "Approved",
        defaultTitle: "Policy Approved",
        defaultDesc: "Your insurance policy has been approved successfully."
    },
    renewal: {
        icon: "↻",
        color: "warning",
        bgClass: "notif-warning",
        label: "Reminder",
        defaultTitle: "Renewal Reminder",
        defaultDesc: "Your insurance policy is due for renewal soon."
    },
    claim_approved: {
        icon: "✓",
        color: "success",
        bgClass: "notif-success",
        label: "Claim Approved",
        defaultTitle: "Claim Status",
        defaultDesc: "Your claim request has been reviewed and approved."
    },
    claim_rejected: {
        icon: "✕",
        color: "danger",
        bgClass: "notif-danger",
        label: "Claim Rejected",
        defaultTitle: "Claim Status",
        defaultDesc: "Your claim request has been reviewed but was not approved."
    },
    payment: {
        icon: "₹",
        color: "success",
        bgClass: "notif-success",
        label: "Payment",
        defaultTitle: "Payment Complete",
        defaultDesc: "Your payment has been completed successfully."
    },
    info: {
        icon: "ℹ",
        color: "info",
        bgClass: "notif-info",
        label: "Info",
        defaultTitle: "Information",
        defaultDesc: "Important information regarding your policy."
    }
};

// Sample notifications for demo (when no Firebase data)
const SAMPLE_NOTIFICATIONS = [
    {
        id: 1,
        type: "approval",
        title: "Policy Approved",
        description: "Your E-Commerce Protection policy has been approved successfully. Coverage is now active.",
        timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(), // 30 mins ago
        read: false,
        actionUrl: "/dashboard"
    },
    {
        id: 2,
        type: "payment",
        title: "Payment Received",
        description: "Your payment of ₹400 for Flow Assurance Plan has been processed successfully.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2 hours ago
        read: false,
        actionUrl: "/dashboard"
    },
    {
        id: 3,
        type: "renewal",
        title: "Renewal Due Soon",
        description: "Your Q-Commerce Protection policy will expire in 5 days. Renew now to avoid coverage gaps.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5 hours ago
        read: true,
        actionUrl: "/dashboard/policies"
    },
    {
        id: 4,
        type: "claim_approved",
        title: "Claim Approved",
        description: "Your claim for work disruption has been approved. ₹400 will be credited to your account.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 day ago
        read: false,
        actionUrl: "/dashboard"
    },
    {
        id: 5,
        type: "claim_rejected",
        title: "Claim Not Approved",
        description: "Your recent claim could not be approved. Work activity was detected during the disruption period.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(), // 2 days ago
        read: true,
        actionUrl: "/dashboard"
    },
    {
        id: 6,
        type: "payment",
        title: "Payout Credited",
        description: "₹400 has been added to your available balance from your approved claim.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(), // 3 days ago
        read: true,
        actionUrl: "/dashboard"
    },
    {
        id: 7,
        type: "info",
        title: "Policy Update",
        description: "New terms and conditions have been added to your policy. Please review them in your profile.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(), // 5 days ago
        read: true,
        actionUrl: "/dashboard/profile"
    },
    {
        id: 8,
        type: "renewal",
        title: "Policy Expiring",
        description: "Your current policy will expire tomorrow. Contact support for renewal assistance.",
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(), // 1 week ago
        read: true,
        actionUrl: "/dashboard/policies"
    }
];

export default function NotificationsPage() {
    const { worker, refreshWorker } = useAuth();
    const navigate = useNavigate();
    const [activeFilter, setActiveFilter] = useState("all");
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedNotif, setSelectedNotif] = useState(null);
    const [showToastForNew, setShowToastForNew] = useState(true);

    // Fetch notifications from Firebase or use sample data
    useEffect(() => {
        if (!worker) return;

        const unsub = onSnapshot(doc(db, "workers", worker._id), (doc) => {
            if (doc.exists()) {
                const data = doc.data();
                const notifs = data.notifications || [];

                // Transform Firebase notifications to our format
                const transformed = notifs.map((n, index) => {
                    let type = "info";
                    if (n.type === "success" || n.text?.includes("Approved")) type = "approval";
                    else if (n.type === "warning" || n.text?.includes("expires") || n.text?.includes("Renewal")) type = "renewal";
                    else if (n.type === "alert" || n.text?.includes("Rejected")) type = "claim_rejected";
                    else if (n.text?.includes("payment") || n.text?.includes("Payment") || n.text?.includes("₹")) type = "payment";

                    return {
                        id: n.id || Date.now() - index,
                        type,
                        title: n.text?.substring(0, 40) || "Notification",
                        description: n.text || "No description available",
                        timestamp: n.date || new Date().toISOString(),
                        read: n.read || false,
                        actionUrl: "/dashboard"
                    };
                });

                // Combine with sample notifications if Firebase has few
                const combined = transformed.length > 0 ? transformed : SAMPLE_NOTIFICATIONS;
                setNotifications(combined.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)));
            } else {
                setNotifications(SAMPLE_NOTIFICATIONS);
            }
            setLoading(false);
        });

        return () => unsub();
    }, [worker]);

    // Filter notifications based on active filter
    const filteredNotifications = notifications.filter(n => {
        switch (activeFilter) {
            case "unread":
                return !n.read;
            case "approved":
                return n.type === "approval" || n.type === "claim_approved";
            case "payments":
                return n.type === "payment";
            case "claims":
                return n.type === "claim_approved" || n.type === "claim_rejected";
            default:
                return true;
        }
    });

    // Get unread count
    const unreadCount = notifications.filter(n => !n.read).length;

    // Format timestamp to relative time
    const formatRelativeTime = (timestamp) => {
        const now = new Date();
        const then = new Date(timestamp);
        const diffMs = now - then;
        const diffMins = Math.floor(diffMs / (1000 * 60));
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffMins < 1) return "Just now";
        if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
        if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
        return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    };

    // Format full date for detail view
    const formatFullDate = (timestamp) => {
        return new Date(timestamp).toLocaleString(undefined, {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    // Mark all as read
    const markAllAsRead = async () => {
        if (!worker || unreadCount === 0) return;

        try {
            const updated = notifications.map(n => ({ ...n, read: true }));
            await updateDoc(doc(db, "workers", worker._id), {
                notifications: updated.map(n => ({
                    id: n.id,
                    text: n.description,
                    type: n.type === 'approval' || n.type === 'claim_approved' ? 'success' :
                        n.type === 'renewal' ? 'warning' :
                            n.type === 'claim_rejected' ? 'alert' : n.type,
                    date: n.timestamp,
                    read: true
                }))
            });
            setNotifications(updated);
            toast.success("All notifications marked as read");
        } catch (error) {
            // Update local state even if Firebase fails
            setNotifications(updated);
            toast.success("All notifications marked as read");
        }
    };

    // Mark single notification as read
    const markAsRead = async (notifId) => {
        const updated = notifications.map(n =>
            n.id === notifId ? { ...n, read: true } : n
        );
        setNotifications(updated);

        if (worker) {
            try {
                await updateDoc(doc(db, "workers", worker._id), {
                    notifications: updated.map(n => ({
                        id: n.id,
                        text: n.description,
                        type: n.type === 'approval' || n.type === 'claim_approved' ? 'success' :
                            n.type === 'renewal' ? 'warning' :
                                n.type === 'claim_rejected' ? 'alert' : n.type,
                        date: n.timestamp,
                        read: n.read
                    }))
                });
            } catch (error) {
                console.error("Failed to update read status:", error);
            }
        }
    };

    // Handle notification click
    const handleNotificationClick = (notif) => {
        markAsRead(notif.id);
        if (notif.actionUrl) {
            navigate(notif.actionUrl);
        }
    };

    // Get notification type info
    const getTypeInfo = (type) => {
        return NOTIFICATION_TYPES[type] || NOTIFICATION_TYPES.info;
    };

    // Filter tabs
    const filterTabs = [
        { id: "all", label: "All", count: notifications.length },
        { id: "unread", label: "Unread", count: unreadCount },
        { id: "approved", label: "Approved", count: notifications.filter(n => n.type === "approval" || n.type === "claim_approved").length },
        { id: "payments", label: "Payments", count: notifications.filter(n => n.type === "payment").length },
        { id: "claims", label: "Claims", count: notifications.filter(n => n.type === "claim_approved" || n.type === "claim_rejected").length }
    ];

    if (loading) {
        return (
            <div className="notifications-page grid-bg">
                <div className="loading-state">
                    <div className="spinner-large"></div>
                    <p>Loading notifications...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="notifications-page grid-bg">
            {/* Main Container */}
            <div className="notif-container">
                {/* Back Button */}
                <button className="back-button fade-up" onClick={() => navigate("/dashboard")}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                    <span>Back to Dashboard</span>
                </button>

                {/* Header */}
                <header className="notif-header fade-up">
                    <div className="notif-header-content">
                        <div className="notif-title-section">
                            <div className="notif-icon-wrapper">
                                <span className="notif-header-icon">🔔</span>
                                {unreadCount > 0 && (
                                    <span className="notif-header-badge">{unreadCount}</span>
                                )}
                            </div>
                            <div>
                                <h1>Notifications</h1>
                                <p className="notif-subtitle">
                                    {unreadCount > 0
                                        ? `You have ${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
                                        : "You're all caught up!"}
                                </p>
                            </div>
                        </div>
                        {unreadCount > 0 && (
                            <button
                                className="mark-all-read-btn"
                                onClick={markAllAsRead}
                            >
                                <span>Mark all as read</span>
                            </button>
                        )}
                    </div>
                </header>

                {/* Filter Tabs */}
                <div className="filter-tabs-container fade-up">
                    <div className="filter-tabs">
                        {filterTabs.map(tab => (
                            <button
                                key={tab.id}
                                className={`filter-tab ${activeFilter === tab.id ? "active" : ""}`}
                                onClick={() => setActiveFilter(tab.id)}
                            >
                                {tab.label}
                                {tab.count > 0 && (
                                    <span className={`tab-count ${activeFilter === tab.id ? 'active' : ''}`}>
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Notifications List */}
                <div className="notifications-list fade-up">
                    {filteredNotifications.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon">📭</div>
                            <h3>No notifications</h3>
                            <p>
                                {activeFilter === "unread"
                                    ? "All notifications have been read"
                                    : activeFilter === "approved"
                                        ? "No approved notifications yet"
                                        : activeFilter === "payments"
                                            ? "No payment notifications yet"
                                            : activeFilter === "claims"
                                                ? "No claim notifications yet"
                                                : "You don't have any notifications yet"}
                            </p>
                        </div>
                    ) : (
                        filteredNotifications.map((notif, index) => {
                            const typeInfo = getTypeInfo(notif.type);
                            return (
                                <div
                                    key={notif.id}
                                    className={`notification-card glass ${notif.read ? 'read' : 'unread'} ${typeInfo.bgClass}`}
                                    style={{ animationDelay: `${index * 0.05}s` }}
                                    onClick={() => handleNotificationClick(notif)}
                                >
                                    {/* Status indicator dot */}
                                    {!notif.read && <div className="unread-indicator"></div>}

                                    {/* Icon */}
                                    <div className={`notif-icon ${typeInfo.color}`}>
                                        {typeInfo.icon}
                                    </div>

                                    {/* Content */}
                                    <div className="notif-content">
                                        <div className="notif-header-row">
                                            <h3 className="notif-title">{notif.title}</h3>
                                            <span className="notif-time">{formatRelativeTime(notif.timestamp)}</span>
                                        </div>
                                        <p className="notif-description">{notif.description}</p>
                                        <div className="notif-meta">
                                            <span className={`notif-type-badge ${typeInfo.color}`}>
                                                {typeInfo.label}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Arrow indicator */}
                                    <div className="notif-arrow">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <polyline points="9 18 15 12 9 6"></polyline>
                                        </svg>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Notification Detail Modal */}
            {selectedNotif && (
                <div className="notif-modal-overlay" onClick={() => setSelectedNotif(null)}>
                    <div className="notif-modal glass" onClick={e => e.stopPropagation()}>
                        <div className="notif-modal-header">
                            <div className={`modal-icon ${getTypeInfo(selectedNotif.type).color}`}>
                                {getTypeInfo(selectedNotif.type).icon}
                            </div>
                            <button className="modal-close" onClick={() => setSelectedNotif(null)}>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <line x1="18" y1="6" x2="6" y2="18"></line>
                                    <line x1="6" y1="6" x2="18" y2="18"></line>
                                </svg>
                            </button>
                        </div>
                        <div className="notif-modal-body">
                            <span className={`modal-type-badge ${getTypeInfo(selectedNotif.type).color}`}>
                                {getTypeInfo(selectedNotif.type).label}
                            </span>
                            <h2>{selectedNotif.title}</h2>
                            <p className="modal-timestamp">{formatFullDate(selectedNotif.timestamp)}</p>
                            <div className="modal-divider"></div>
                            <p className="modal-description">{selectedNotif.description}</p>
                            {selectedNotif.actionUrl && (
                                <button
                                    className="modal-action-btn btn-primary"
                                    onClick={() => {
                                        navigate(selectedNotif.actionUrl);
                                        setSelectedNotif(null);
                                    }}
                                >
                                    View Details
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}