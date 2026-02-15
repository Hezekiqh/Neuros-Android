import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity
import UIKit
import SwiftUI
import React
import UserNotifications

@objc(PhoenixAppBlocker)
class PhoenixAppBlocker: RCTEventEmitter {
    
    private let store = ManagedSettingsStore()
    private let center = AuthorizationCenter.shared
    private var hasListeners = false
    
    // MARK: - RCTEventEmitter Setup
    
    override static func moduleName() -> String! {
        return "PhoenixAppBlocker"
    }
    
    @objc override static func requiresMainQueueSetup() -> Bool {
        return true
    }
    
    override func supportedEvents() -> [String]! {
        return ["onBlockingStatusChanged", "onAuthorizationChanged", "onSelectionChanged"]
    }
    
    override func startObserving() {
        hasListeners = true
    }
    
    override func stopObserving() {
        hasListeners = false
    }
    
    // MARK: - Authorization Methods
    
    @objc(requestAuthorization:rejecter:)
    func requestAuthorization(_ resolve: @escaping RCTPromiseResolveBlock,
                             rejecter reject: @escaping RCTPromiseRejectBlock) {
        Task { @MainActor in
            do {
                try await center.requestAuthorization(for: .individual)
                resolve(["status": "authorized"])
            } catch {
                reject("AUTH_ERROR", "Failed to request authorization: \(error.localizedDescription)", error)
            }
        }
    }
    
    @objc(checkAuthorizationStatus:rejecter:)
    func checkAuthorizationStatus(_ resolve: @escaping RCTPromiseResolveBlock,
                                  rejecter reject: @escaping RCTPromiseRejectBlock) {
        let status = center.authorizationStatus
        var statusString = "notDetermined"
        
        switch status {
        case .approved:
            statusString = "authorized"
        case .denied:
            statusString = "denied"
        case .notDetermined:
            statusString = "notDetermined"
        @unknown default:
            statusString = "unknown"
        }
        
        resolve(["status": statusString])
    }
    
    // MARK: - App Selection Methods
    
    @objc(presentAppPicker:rejecter:)
    func presentAppPicker(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
        print("📱 [PhoenixAppBlocker] presentAppPicker called")
        
        DispatchQueue.main.async {
            guard let windowScene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
                  let rootViewController = windowScene.windows.first?.rootViewController else {
                print("❌ [PhoenixAppBlocker] Could not find root view controller")
                reject("UI_ERROR", "Could not find root view controller", nil)
                return
            }
            
            // Find the topmost presented view controller
            var topController = rootViewController
            while let presented = topController.presentedViewController {
                topController = presented
            }
            
            print("📱 [PhoenixAppBlocker] Creating AppPickerViewController...")
            let pickerController = AppPickerViewController()
            pickerController.onSelectionComplete = { [weak self] selection in
                print("✅ [PhoenixAppBlocker] onSelectionComplete callback triggered")
                print("   Apps: \(selection.applicationTokens.count)")
                print("   Categories: \(selection.categoryTokens.count)")
                print("   WebDomains: \(selection.webDomainTokens.count)")
                self?.handleAppSelection(selection, resolve: resolve)
            }
            pickerController.onCancel = {
                print("🚫 [PhoenixAppBlocker] User cancelled app picker")
                resolve(["cancelled": true])
            }
            
            let navController = UINavigationController(rootViewController: pickerController)
            navController.modalPresentationStyle = .pageSheet
            
            print("📱 [PhoenixAppBlocker] Presenting app picker...")
            topController.present(navController, animated: true)
        }
    }
    
    private let appGroupID = "group.com.hezekiah.phoenix"
    
    private func handleAppSelection(_ selection: FamilyActivitySelection, resolve: @escaping RCTPromiseResolveBlock) {
        let appCount = selection.applicationTokens.count
        let categoryCount = selection.categoryTokens.count
        let webCount = selection.webDomainTokens.count
        
        print("[PhoenixAppBlocker] handleAppSelection called - Apps: \(appCount), Categories: \(categoryCount), WebDomains: \(webCount)")
        
        // Store the selection in app group UserDefaults for persistence
        let encoder = JSONEncoder()
        do {
            let encoded = try encoder.encode(selection)
            print("[PhoenixAppBlocker] Encoded selection to \(encoded.count) bytes")
            
            // Save to standard defaults
            UserDefaults.standard.set(encoded, forKey: "selectedApps")
            UserDefaults.standard.synchronize()
            print("[PhoenixAppBlocker] Saved to standard UserDefaults")
            
            // Save to app group defaults
            if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
                sharedDefaults.set(encoded, forKey: "selectedApps")
                sharedDefaults.synchronize()
                print("[PhoenixAppBlocker] Saved to app group UserDefaults")
            } else {
                print("[PhoenixAppBlocker] WARNING: Could not access app group UserDefaults!")
            }
            
            // Verify save
            if let verifyData = UserDefaults.standard.data(forKey: "selectedApps") {
                print("[PhoenixAppBlocker] Verified: \(verifyData.count) bytes in standard defaults")
            } else {
                print("[PhoenixAppBlocker] ERROR: Data not found in standard defaults after save!")
            }
            
        } catch {
            print("[PhoenixAppBlocker] ERROR encoding selection: \(error)")
        }
        
        print("[PhoenixAppBlocker] Selection saved - Apps: \(appCount), Categories: \(categoryCount), WebDomains: \(webCount)")
        
        resolve([
            "success": true,
            "appCount": appCount,
            "categoryCount": categoryCount,
            "webDomainCount": webCount,
            "totalCount": appCount + categoryCount + webCount
        ])
    }
    
    // MARK: - Blocking Methods
    
    @objc(enableBlocking:rejecter:)
    func enableBlocking(_ resolve: @escaping RCTPromiseResolveBlock,
                        rejecter reject: @escaping RCTPromiseRejectBlock) {
        // Try app group first, then fall back to standard defaults
        var data: Data? = nil
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            data = sharedDefaults.data(forKey: "selectedApps")
        }
        if data == nil {
            data = UserDefaults.standard.data(forKey: "selectedApps")
        }
        
        guard let selectionData = data,
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: selectionData) else {
            print("[PhoenixAppBlocker] enableBlocking failed - No apps selected")
            reject("NO_SELECTION", "No apps selected. Please select apps first.", nil)
            return
        }
        
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        
        // Store blocking state
        UserDefaults.standard.set(true, forKey: "isBlocking")
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "blockingStartTime")
        
        // Share with app group for extensions
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            sharedDefaults.set(true, forKey: "isBlocking")
            sharedDefaults.set(Date().timeIntervalSince1970, forKey: "blockingStartTime")
            sharedDefaults.synchronize()
        }
        
        print("[PhoenixAppBlocker] Blocking enabled")
        resolve(["success": true, "message": "Blocking enabled"])
        
        if hasListeners {
            sendEvent(withName: "onBlockingStatusChanged", body: ["isBlocking": true])
        }
    }
    
    @objc(disableBlocking:rejecter:)
    func disableBlocking(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
        store.shield.applications = nil
        store.shield.applicationCategories = nil
        store.shield.webDomains = nil
        
        // Update blocking state
        UserDefaults.standard.set(false, forKey: "isBlocking")
        
        // Update shared defaults
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            sharedDefaults.set(false, forKey: "isBlocking")
            sharedDefaults.synchronize()
        }
        
        print("[PhoenixAppBlocker] Blocking disabled")
        resolve(["success": true, "message": "Blocking disabled"])
        
        if hasListeners {
            sendEvent(withName: "onBlockingStatusChanged", body: ["isBlocking": false])
        }
    }
    
    @objc(getBlockingStatus:rejecter:)
    func getBlockingStatus(_ resolve: @escaping RCTPromiseResolveBlock,
                           rejecter reject: @escaping RCTPromiseRejectBlock) {
        let isBlocking = UserDefaults.standard.bool(forKey: "isBlocking")
        let startTime = UserDefaults.standard.double(forKey: "blockingStartTime")

        let startTimeValue: Any = startTime > 0 ? NSNumber(value: startTime * 1000) : NSNull()

        resolve([
            "isBlocking": NSNumber(value: isBlocking),
            "startTime": startTimeValue
        ])
    }
    
    @objc(getSelectedAppsCount:rejecter:)
    func getSelectedAppsCount(_ resolve: @escaping RCTPromiseResolveBlock,
                              rejecter reject: @escaping RCTPromiseRejectBlock) {
        print("🔍 [PhoenixAppBlocker] getSelectedAppsCount called")
        
        // Try app group first, then fall back to standard defaults
        var data: Data? = nil
        var source = "none"
        
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            data = sharedDefaults.data(forKey: "selectedApps")
            if data != nil {
                source = "appGroup"
                print("🔍 [PhoenixAppBlocker] Found data in app group: \(data!.count) bytes")
            } else {
                print("🔍 [PhoenixAppBlocker] No data in app group")
            }
        } else {
            print("⚠️ [PhoenixAppBlocker] Could not access app group UserDefaults!")
        }
        
        if data == nil {
            data = UserDefaults.standard.data(forKey: "selectedApps")
            if data != nil {
                source = "standard"
                print("🔍 [PhoenixAppBlocker] Found data in standard defaults: \(data!.count) bytes")
            } else {
                print("🔍 [PhoenixAppBlocker] No data in standard defaults either")
            }
        }
        
        guard let selectionData = data else {
            print("❌ [PhoenixAppBlocker] No selection data found anywhere!")
            resolve(["count": 0, "apps": 0, "categories": 0, "webDomains": 0])
            return
        }
        
        // Try to decode
        do {
            let selection = try JSONDecoder().decode(FamilyActivitySelection.self, from: selectionData)
            let appCount = selection.applicationTokens.count
            let categoryCount = selection.categoryTokens.count
            let webCount = selection.webDomainTokens.count
            
            print("✅ [PhoenixAppBlocker] Decoded selection from \(source):")
            print("   Apps: \(appCount)")
            print("   Categories: \(categoryCount)")
            print("   WebDomains: \(webCount)")
            
            resolve([
                "count": appCount + categoryCount + webCount,
                "apps": appCount,
                "categories": categoryCount,
                "webDomains": webCount
            ])
        } catch {
            print("❌ [PhoenixAppBlocker] Failed to decode selection: \(error)")
            resolve(["count": 0, "apps": 0, "categories": 0, "webDomains": 0])
        }
    }
    
    @objc(clearSelectedApps:rejecter:)
    func clearSelectedApps(_ resolve: @escaping RCTPromiseResolveBlock,
                           rejecter reject: @escaping RCTPromiseRejectBlock) {
        UserDefaults.standard.removeObject(forKey: "selectedApps")
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            sharedDefaults.removeObject(forKey: "selectedApps")
            sharedDefaults.synchronize()
        }
        print("[PhoenixAppBlocker] Selection cleared")
        resolve(["success": true])
    }
    
    // MARK: - Force Block with Notification (Timer Expired)
    
    @objc(forceBlockAndNotify:message:rejecter:)
    func forceBlockAndNotify(_ title: String,
                             message: String,
                             rejecter reject: @escaping RCTPromiseRejectBlock) {
        // This is called when the unblock timer expires
        // It immediately enables blocking and sends a local notification
        
        // Try app group first, then fall back to standard defaults
        var data: Data? = nil
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            data = sharedDefaults.data(forKey: "selectedApps")
        }
        if data == nil {
            data = UserDefaults.standard.data(forKey: "selectedApps")
        }
        
        guard let selectionData = data,
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: selectionData) else {
            print("[PhoenixAppBlocker] forceBlockAndNotify - No apps selected")
            reject("NO_SELECTION", "No apps selected", nil)
            return
        }
        
        // Enable blocking immediately - this will show shield on blocked apps
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        
        // Update blocking state
        UserDefaults.standard.set(true, forKey: "isBlocking")
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            sharedDefaults.set(true, forKey: "isBlocking")
            sharedDefaults.synchronize()
        }
        
        print("[PhoenixAppBlocker] Force block enabled - apps will show shield overlay")
        
        // Send a critical local notification to alert the user
        sendTimerExpiredNotification(title: title, message: message)
        
        if hasListeners {
            sendEvent(withName: "onBlockingStatusChanged", body: ["isBlocking": true, "reason": "timerExpired"])
        }
    }
    
    @objc(forceBlockAndNotify:message:resolver:rejecter:)
    func forceBlockAndNotifyWithResolver(_ title: String,
                                         message: String,
                                         resolver resolve: @escaping RCTPromiseResolveBlock,
                                         rejecter reject: @escaping RCTPromiseRejectBlock) {
        // Try app group first, then fall back to standard defaults
        var data: Data? = nil
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            data = sharedDefaults.data(forKey: "selectedApps")
        }
        if data == nil {
            data = UserDefaults.standard.data(forKey: "selectedApps")
        }
        
        guard let selectionData = data,
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: selectionData) else {
            print("[PhoenixAppBlocker] forceBlockAndNotify - No apps selected")
            reject("NO_SELECTION", "No apps selected", nil)
            return
        }
        
        // Enable blocking immediately - this will show shield on blocked apps
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        
        // Update blocking state
        UserDefaults.standard.set(true, forKey: "isBlocking")
        if let sharedDefaults = UserDefaults(suiteName: appGroupID) {
            sharedDefaults.set(true, forKey: "isBlocking")
            sharedDefaults.synchronize()
        }
        
        print("[PhoenixAppBlocker] Force block enabled with notification - title: \(title)")
        
        // Send a critical local notification to alert the user
        sendTimerExpiredNotification(title: title, message: message)
        
        if hasListeners {
            sendEvent(withName: "onBlockingStatusChanged", body: ["isBlocking": true, "reason": "timerExpired"])
        }
        
        resolve(["success": true, "message": "Blocking enabled and notification requested"])
    }
    
    // MARK: - Local Notification Helper
    
    private func sendTimerExpiredNotification(title: String, message: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = message
        content.sound = UNNotificationSound.defaultCritical // Use critical sound for attention
        content.interruptionLevel = .timeSensitive // iOS 15+ time-sensitive notification
        
        // Add a category for actionable notification
        content.categoryIdentifier = "TIMER_EXPIRED"
        
        // ✅ ENHANCED: Add a badge to get attention
        content.badge = 1
        
        // Cancel any pending timer expired notifications to avoid duplicates
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["timer_expired"])
        
        // Trigger immediately
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.1, repeats: false)
        
        // Use a fixed identifier to prevent duplicate notifications
        let request = UNNotificationRequest(
            identifier: "timer_expired",
            content: content,
            trigger: trigger
        )
        
        UNUserNotificationCenter.current().add(request) { error in
            if let error = error {
                print("[PhoenixAppBlocker] Failed to send notification: \(error)")
            } else {
                print("[PhoenixAppBlocker] Timer expired notification sent")
            }
        }
    }
}

// MARK: - App Picker View Controller

class AppPickerViewController: UIHostingController<AppPickerView> {
    var onSelectionComplete: ((FamilyActivitySelection) -> Void)?
    var onCancel: (() -> Void)?
    
    init() {
        print("🎯 [AppPickerViewController] init called")
        let view = AppPickerView()
        super.init(rootView: view)
        
        self.rootView = AppPickerView(
            onSave: { [weak self] selection in
                print("💾 [AppPickerViewController] onSave called with selection:")
                print("   Apps: \(selection.applicationTokens.count)")
                print("   Categories: \(selection.categoryTokens.count)")
                print("   WebDomains: \(selection.webDomainTokens.count)")
                self?.dismiss(animated: true) {
                    print("💾 [AppPickerViewController] Dismissed, calling onSelectionComplete")
                    self?.onSelectionComplete?(selection)
                }
            },
            onCancel: { [weak self] in
                print("🚫 [AppPickerViewController] onCancel called")
                self?.dismiss(animated: true) {
                    self?.onCancel?()
                }
            }
        )
    }
    
    @MainActor required dynamic init?(coder aDecoder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }
}

struct AppPickerView: View {
    @State private var selection = FamilyActivitySelection()
    
    private let appGroupID = "group.com.hezekiah.phoenix"
    
    var onSave: ((FamilyActivitySelection) -> Void)?
    var onCancel: (() -> Void)?
    
    init(onSave: ((FamilyActivitySelection) -> Void)? = nil, onCancel: (() -> Void)? = nil) {
        self.onSave = onSave
        self.onCancel = onCancel
        
        // Load existing selection - try app group first, then standard
        var data: Data? = nil
        if let sharedDefaults = UserDefaults(suiteName: "group.com.hezekiah.phoenix") {
            data = sharedDefaults.data(forKey: "selectedApps")
            print("[AppPickerView] Loaded \(data?.count ?? 0) bytes from app group")
        }
        if data == nil {
            data = UserDefaults.standard.data(forKey: "selectedApps")
            print("[AppPickerView] Loaded \(data?.count ?? 0) bytes from standard defaults")
        }
        
        if let selectionData = data,
           let existingSelection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: selectionData) {
            _selection = State(initialValue: existingSelection)
            print("[AppPickerView] Restored selection - Apps: \(existingSelection.applicationTokens.count), Categories: \(existingSelection.categoryTokens.count)")
        } else {
            print("[AppPickerView] No existing selection found")
        }
    }
    
    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                Button("Cancel") {
                    print("🚫 [AppPickerView] Cancel button tapped")
                    onCancel?()
                }
                .foregroundColor(.red)
                
                Spacer()
                
                Text("Select Apps to Block")
                    .font(.headline)
                    .foregroundColor(.white)
                
                Spacer()
                
                Button("Save") {
                    print("💾 [AppPickerView] Save button tapped")
                    print("   Current selection - Apps: \(selection.applicationTokens.count)")
                    print("   Current selection - Categories: \(selection.categoryTokens.count)")
                    print("   Current selection - WebDomains: \(selection.webDomainTokens.count)")
                    onSave?(selection)
                }
                .foregroundColor(.cyan)
                .fontWeight(.bold)
            }
            .padding()
            .background(Color.black.opacity(0.9))
            
            // Family Activity Picker
            FamilyActivityPicker(selection: $selection)
                .preferredColorScheme(.dark)
        }
        .background(Color.black)
        .onChange(of: selection) { newSelection in
            print("📝 [AppPickerView] Selection changed:")
            print("   Apps: \(newSelection.applicationTokens.count)")
            print("   Categories: \(newSelection.categoryTokens.count)")
            print("   WebDomains: \(newSelection.webDomainTokens.count)")
        }
    }
}
