// src/Components/NotificationListener/NotificationListener.jsx
import React from "react";
import { useNotifications } from "../../Provider/NotificationProvider";
import { useNavigate } from "react-router-dom";
import "./style.css";

/**
 * NotificationListener
 * - Navigates based on notification.type and notification.meta fields (request_id, object_id, reversal_entry_id)
 * - View button / clicking row will navigate and mark read locally
 * - Dismiss button removes notification only
 */
const NotificationListener = () => {
  const { notifications, removeNotification, clearNotifications, markReadLocal } = useNotifications();
  const navigate = useNavigate();
  console.log(notifications)

  // derive app route & whether to open in new tab from notification
  const getNavigationTarget = (n) => {
    const meta = n.meta || {};
    const type = String(n.type || "").toUpperCase();

    // helper to coerce ids
    const objId = meta.object_id ?? meta.objectId ?? meta.entry_id ?? null;
    const requestId = meta.request_id ?? meta.requestId ?? null;
    const reversalId = meta.reversal_entry_id ?? meta.reversal_entryId ?? null;

    // 1) Prefer mapping by known notification type + meta ids
    switch (type) {
      case "DEMERIT_AWARDED":
      case "MERIT_AWARDED":
        if (objId) return { route: `/points-entries/${objId}`, external: false };
        break;

      case "MERIT_REVERSED":
        if (reversalId) return { route: `/points-entries/${reversalId}`, external: false };
        if (objId) return { route: `/points-entries/${objId}`, external: false };
        break;

      case "POINT_REQUEST_APPROVED":
      case "POINT_REQUEST_REJECTED":
      case "POINT_REQUEST_CANCELLED":
      case "POINT_REQUEST_SUBMITTED":
      case "POINT_REQUEST_MODIFIED":
        if (requestId) return { route: `/requests/${requestId}`, external: false };
        if (objId) return { route: `/requests/${objId}`, external: false };
        break;
      case "AGGREGATE_UPDATED":
        return { route : "/",external : false}
      default:
        break;
    }

    // 2) Fallback: if server supplied a navigate_url, try to interpret it.
    if (n.navigate_url && typeof n.navigate_url === "string") {
      try {
        // Build a URL relative to current origin so we can parse either absolute or relative URLs.
        const parsed = new URL(n.navigate_url, window.location.origin);
        const isSameOrigin = parsed.origin === window.location.origin;
        const pathname = parsed.pathname; // e.g. /api/v1/point-entries/<id>/

        // If the URL points to known API endpoints, convert to frontend route:
        // - /api/v1/point-entries/:id/ -> /points-entries/:id
        // - /api/v1/point-requests/:id/ -> /requests/:id
        // - /api/v1/tickets/:id/ -> /tickets/:id
        // Add other patterns here as needed.
        const entryMatch = pathname.match(/\/api\/v\d+\/point-entries\/([0-9a-fA-F-]+)\/?$/);
        if (entryMatch) return { route: `/points-entries/${entryMatch[1]}`, external: false };

        const requestMatch = pathname.match(/\/api\/v\d+\/point-requests\/([0-9a-fA-F-]+)\/?$/);
        if (requestMatch) return { route: `/requests/${requestMatch[1]}`, external: false };

        const ticketMatch = pathname.match(/\/api\/v\d+\/tickets\/([0-9a-fA-F-]+)\/?$/);
        if (ticketMatch) return { route: `/tickets/${ticketMatch[1]}`, external: false };

        // If it's same-origin but not an API URL, treat as internal route using the pathname.
        if (isSameOrigin) {
          // If the server accidentally returned an API path but unknown shape,
          // try a simple transformation: remove leading /api/v1 and use remainder.
          const apiPrefixMatch = pathname.match(/^\/api\/v\d+\/(.+)$/);
          if (apiPrefixMatch) {
            // ensure we have a leading slash
            const converted = `/${apiPrefixMatch[1].replace(/\/$/, "")}`;
            return { route: converted, external: false };
          }

          // Otherwise use the pathname as-is (this will navigate inside the SPA)
          return { route: pathname, external: false };
        }

        // Different origin => open externally in new tab
        return { route: parsed.href, external: true };
      } catch (e) {
        // If URL parsing fails, fall back to treating it as a relative route string
        if (n.navigate_url.startsWith("/")) return { route: n.navigate_url, external: false };
        return { route: n.navigate_url, external: /^https?:\/\//i.test(n.navigate_url) ? true : false };
      }
    }

    // final fallback: nothing we can do
    return null;
  };

  const handleOpen = (n) => {
    const target = getNavigationTarget(n);

    if (!target) {
      // No route target known: mark read locally and remove
      markReadLocal(n.id);
      removeNotification(n.id);
      return;
    }

    // mark read locally
    markReadLocal(n.id);
    // remove from the list
    removeNotification(n.id);

    if (target.external) {
      // open absolute external urls in new tab
      window.open(target.route, "_blank", "noopener,noreferrer");
    } else {
      // internal navigate using react-router
      try {
        navigate(target.route);
      } catch (e) {
        // fallback in the rare case navigate fails
        window.location.href = target.route;
      }
    }
  };

  if (!notifications || notifications.length === 0) return null;

  return (
    <div className="nl-root-simple" aria-live="polite">
      <div className="nl-header">
        <strong>Notifications</strong>
        <button className="nl-clear" onClick={clearNotifications} aria-label="Clear notifications">Clear</button>
      </div>

      <div className="nl-list">
        {notifications.map((n) => (
          <div key={n.id} className={`nl-row ${n.is_read ? "read" : "unread"}`}>
            <div className="nl-left">
              <div className="nl-dot" aria-hidden />
            </div>

            <div
              className="nl-body"
              onClick={() => handleOpen(n)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") handleOpen(n); }}
            >
              <div className="nl-title">{n.title || (n.type ?? "Notification")}</div>
              <div className="nl-msg">{n.message}</div>
            </div>

            <div className="nl-actions">
              <button
                className="nl-view"
                onClick={(ev) => { ev.stopPropagation(); handleOpen(n); }}
                aria-label="View notification"
              >
                View
              </button>
              <button
                className="nl-dismiss"
                onClick={(ev) => { ev.stopPropagation(); removeNotification(n.id); }}
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default NotificationListener;
