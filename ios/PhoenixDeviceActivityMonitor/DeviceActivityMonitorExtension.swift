//
//  DeviceActivityMonitorExtension.swift
//  PhoenixDeviceActivityMonitor
//
//  Created by Hezekiah Hopkins on 1/8/26.
//
//  This extension monitors app usage in real-time and triggers shield
//  overlays when time limits are reached - even while the user is
//  INSIDE the blocked app. This is how Opal "kicks you out" of apps.
//

import DeviceActivity
import ManagedSettings
import FamilyControls
import Foundation
import UserNotifications

/// Extension that monitors device activity and triggers shields when thresholds are reached
class DeviceActivityMonitorExtension: DeviceActivityMonitor {
    
    private let store = ManagedSettingsStore()
    
    // App group for sharing data with main app
    private var sharedDefaults: UserDefaults? {
        return UserDefaults(suiteName: "group.com.hezekiah.phoenix")
    }
    
    // MARK: - DeviceActivityMonitor Callbacks
    
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        
        print("📱 [DeviceActivityMonitor] Interval started for: \(activity.rawValue)")
        
        // ⚡ IMPORTANT: Apply shields immediately when interval starts!
        // This ensures blocking works even without waiting for threshold
        enableBlockingFromSelection()
        
        // When interval starts, we could enable monitoring state
        sharedDefaults?.set(true, forKey: "monitoringActive")
    }
    
    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        
        print("📱 [DeviceActivityMonitor] Interval ended for: \(activity.rawValue)")
        
        // When interval ends (timer expired), APPLY SHIELDS!
        // This is the key - shields get applied even if user is IN the app
        enableBlockingFromSelection()
        sendTimerExpiredNotification()
        
        sharedDefaults?.set(false, forKey: "monitoringActive")
        sharedDefaults?.set(true, forKey: "timerExpiredWhileInApp")
        sharedDefaults?.set(Date().timeIntervalSince1970, forKey: "timerExpiredAt")
    }
    
    /// THIS IS THE KEY METHOD - Called when usage threshold is reached!
    /// This triggers while the user is INSIDE the blocked app
    override func eventDidReachThreshold(_ event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
        super.eventDidReachThreshold(event, activity: activity)
        
        print("🚨 [DeviceActivityMonitor] THRESHOLD REACHED: \(event.rawValue)")
        
        // IMMEDIATELY apply shields - this creates the popup overlay!
        enableBlockingFromSelection()
        
        // Send aggressive notification
        sendTimerExpiredNotification()
        
        // Mark that timer expired while in app
        sharedDefaults?.set(true, forKey: "timerExpiredWhileInApp")
        sharedDefaults?.set(Date().timeIntervalSince1970, forKey: "timerExpiredAt")
    }
    
    override func intervalWillStartWarning(for activity: DeviceActivityName) {
        super.intervalWillStartWarning(for: activity)
        print("⚠️ [DeviceActivityMonitor] Interval will start warning")
    }
    
    override func intervalWillEndWarning(for activity: DeviceActivityName) {
        super.intervalWillEndWarning(for: activity)
        
        print("⚠️ [DeviceActivityMonitor] Interval will end warning - time almost up!")
        
        // Send warning notification
        sendWarningNotification()
    }
    
    override func eventWillReachThresholdWarning(_ event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
        super.eventWillReachThresholdWarning(event, activity: activity)
        
        print("⚠️ [DeviceActivityMonitor] Threshold warning: \(event.rawValue)")
        
        // Send a warning notification before the hard limit
        sendWarningNotification()
    }
    
    // MARK: - Blocking Methods
    
    /// Load saved app selection and apply shields
    private func enableBlockingFromSelection() {
        // Load saved app selection from shared defaults
        guard let data = sharedDefaults?.data(forKey: "selectedApps"),
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else {
            print("❌ [DeviceActivityMonitor] No app selection found in shared defaults")
            return
        }
        
        print("🛡️ [DeviceActivityMonitor] Applying shields to \(selection.applicationTokens.count) apps")
        
        // Apply shields - THIS CREATES THE BLOCKING OVERLAY!
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        
        // Update shared state
        sharedDefaults?.set(true, forKey: "isBlocking")
        
        print("✅ [DeviceActivityMonitor] Shields applied successfully!")
    }
    
    // MARK: - Notifications
    
    private func sendTimerExpiredNotification() {
        // Cancel any previously scheduled notifications to avoid spam
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
        
        let content = UNMutableNotificationContent()
        content.title = "⏰ Time's Up!"
        content.body = "Your screen time has ended. Time to take a break!"
        content.sound = .defaultCritical
        content.interruptionLevel = .timeSensitive
        
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.1, repeats: false)
        let request = UNNotificationRequest(
            identifier: "phoenix.timer.expired",  // Use fixed ID to prevent duplicates
            content: content,
            trigger: trigger
        )
        
        UNUserNotificationCenter.current().add(request) { error in
            if let error = error {
                print("❌ [DeviceActivityMonitor] Notification error: \(error)")
            }
        }
        
        // NOTE: Removed follow-up notifications to avoid notification spam
        // Only one notification is sent when time expires
    }
    
    private func sendWarningNotification() {
        let content = UNMutableNotificationContent()
        content.title = "⚠️ Time Running Low"
        content.body = "Your screen time is almost up. Finish what you're doing!"
        content.sound = .default
        content.interruptionLevel = .active
        
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.1, repeats: false)
        let request = UNNotificationRequest(
            identifier: "phoenix.timer.warning.\(UUID().uuidString)",
            content: content,
            trigger: trigger
        )
        
        UNUserNotificationCenter.current().add(request)
    }
}
