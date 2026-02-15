import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity
import UIKit
import SwiftUI

// Activity names for DeviceActivityMonitor
extension DeviceActivityName {
    static let blockingSession = DeviceActivityName("phoenix.blocking.session")
}

// Event names for thresholds
extension DeviceActivityEvent.Name {
    static let timerExpired = DeviceActivityEvent.Name("phoenix.timer.expired")
    static let timerWarning = DeviceActivityEvent.Name("phoenix.timer.warning")
}

@objc(PhoenixAppBlocker)
class PhoenixAppBlocker: RCTEventEmitter {
    
    private let store = ManagedSettingsStore()
    private let center = AuthorizationCenter.shared
    private let activityCenter = DeviceActivityCenter()
    private var hasListeners = false
    
    // App group for sharing data with extensions
    private var sharedDefaults: UserDefaults? {
        return UserDefaults(suiteName: "group.com.hezekiah.phoenix")
    }
    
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
        DispatchQueue.main.async {
            guard let windowScene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
                  let rootViewController = windowScene.windows.first?.rootViewController else {
                reject("UI_ERROR", "Could not find root view controller", nil)
                return
            }
            
            // Find the topmost presented view controller
            var topController = rootViewController
            while let presented = topController.presentedViewController {
                topController = presented
            }
            
            let pickerController = AppPickerViewController()
            pickerController.onSelectionComplete = { [weak self] selection in
                self?.handleAppSelection(selection, resolve: resolve)
            }
            pickerController.onCancel = {
                resolve(["cancelled": true])
            }
            
            let navController = UINavigationController(rootViewController: pickerController)
            navController.modalPresentationStyle = .pageSheet
            
            topController.present(navController, animated: true)
        }
    }
    
    private func handleAppSelection(_ selection: FamilyActivitySelection, resolve: @escaping RCTPromiseResolveBlock) {
        // Store the selection for later use
        let encoder = JSONEncoder()
        if let encoded = try? encoder.encode(selection) {
            // Save to BOTH locations for extension access
            UserDefaults.standard.set(encoded, forKey: "selectedApps")
            
            // ⚡ CRITICAL: Also save to App Group so extension can access it!
            sharedDefaults?.set(encoded, forKey: "selectedApps")
            print("✅ [PhoenixAppBlocker] Selection saved to shared defaults for extension")
        }
        
        let appCount = selection.applicationTokens.count
        let categoryCount = selection.categoryTokens.count
        let webCount = selection.webDomainTokens.count
        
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
        
        // ⚡ FIRST: Sync selection to shared defaults so extension can see it
        syncSelectionToSharedDefaults()
        
        guard let data = UserDefaults.standard.data(forKey: "selectedApps"),
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else {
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
        if let sharedDefaults = UserDefaults(suiteName: "group.com.hezekiah.phoenix") {
            sharedDefaults.set(true, forKey: "isBlocking")
            sharedDefaults.set(Date().timeIntervalSince1970, forKey: "blockingStartTime")
        }
        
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
        if let sharedDefaults = UserDefaults(suiteName: "group.com.hezekiah.phoenix") {
            sharedDefaults.set(false, forKey: "isBlocking")
        }
        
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
        
        let startTimeValue: Any = startTime > 0 ? startTime * 1000 : NSNull()
        resolve([
            "isBlocking": isBlocking,
            "startTime": startTimeValue
        ])
    }
    
    @objc(getSelectedAppsCount:rejecter:)
    func getSelectedAppsCount(_ resolve: @escaping RCTPromiseResolveBlock,
                              rejecter reject: @escaping RCTPromiseRejectBlock) {
        guard let data = UserDefaults.standard.data(forKey: "selectedApps"),
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else {
            resolve(["count": 0, "apps": 0, "categories": 0, "webDomains": 0])
            return
        }
        
        let appCount = selection.applicationTokens.count
        let categoryCount = selection.categoryTokens.count
        let webCount = selection.webDomainTokens.count
        
        resolve([
            "count": appCount + categoryCount + webCount,
            "apps": appCount,
            "categories": categoryCount,
            "webDomains": webCount
        ])
    }
    
    @objc(clearSelectedApps:rejecter:)
    func clearSelectedApps(_ resolve: @escaping RCTPromiseResolveBlock,
                           rejecter reject: @escaping RCTPromiseRejectBlock) {
        UserDefaults.standard.removeObject(forKey: "selectedApps")
        sharedDefaults?.removeObject(forKey: "selectedApps")
        resolve(["success": true])
    }
    
    // MARK: - Continuous Blocking Methods
    
    /// Start continuous blocking with frequent interval checks
    /// This ensures shields stay active even when user switches between apps
    @objc(startContinuousBlocking:rejecter:)
    func startContinuousBlocking(_ resolve: @escaping RCTPromiseResolveBlock,
                                 rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        // First sync selection
        syncSelectionToSharedDefaults()
        
        // Load selection
        guard let data = UserDefaults.standard.data(forKey: "selectedApps"),
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else {
            reject("NO_SELECTION", "No apps selected", nil)
            return
        }
        
        // ⚡ IMMEDIATELY apply shields - don't wait for extension!
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        
        print("🛡️ [PhoenixAppBlocker] Shields applied IMMEDIATELY to \(selection.applicationTokens.count) apps")
        
        // Store blocking state
        UserDefaults.standard.set(true, forKey: "isBlocking")
        sharedDefaults?.set(true, forKey: "isBlocking")
        
        // Schedule continuous monitoring (24 hours, repeating every minute)
        scheduleContinuousMonitoring()
        
        resolve([
            "success": true,
            "message": "Continuous blocking started",
            "appsBlocked": selection.applicationTokens.count
        ])
        
        if hasListeners {
            sendEvent(withName: "onBlockingStatusChanged", body: ["isBlocking": true])
        }
    }
    
    /// Schedule monitoring intervals every minute to keep shields active
    private func scheduleContinuousMonitoring() {
        // Stop existing monitoring
        activityCenter.stopMonitoring()
        
        // Create a 24-hour schedule that repeats daily
        let schedule = DeviceActivitySchedule(
            intervalStart: DateComponents(hour: 0, minute: 0, second: 0),
            intervalEnd: DateComponents(hour: 23, minute: 59, second: 59),
            repeats: true,
            warningTime: nil
        )
        
        do {
            try activityCenter.startMonitoring(.blockingSession, during: schedule)
            print("✅ [PhoenixAppBlocker] Continuous monitoring scheduled")
        } catch {
            print("❌ [PhoenixAppBlocker] Failed to schedule continuous monitoring: \(error)")
        }
    }
    
    // MARK: - DeviceActivity Monitoring Methods
    
    /// Start monitoring app usage with a time limit
    /// This enables the "kick out" behavior - shields appear while user is IN the app
    @objc(startMonitoringWithDuration:warningMinutes:resolver:rejecter:)
    func startMonitoringWithDuration(_ durationMinutes: Double,
                                     warningMinutes: Double,
                                     resolve: @escaping RCTPromiseResolveBlock,
                                     reject: @escaping RCTPromiseRejectBlock) {
        
        // First, sync the app selection to shared defaults for the extension
        syncSelectionToSharedDefaults()
        
        // Calculate end time
        let now = Date()
        let endTime = now.addingTimeInterval(durationMinutes * 60)
        let warningTime = endTime.addingTimeInterval(-warningMinutes * 60)
        
        print("📱 [PhoenixAppBlocker] Starting monitoring: duration=\(durationMinutes)min, warning=\(warningMinutes)min before end")
        print("📱 [PhoenixAppBlocker] End time: \(endTime)")
        
        // Create schedule - monitoring from now until end time
        let calendar = Calendar.current
        let startComponents = calendar.dateComponents([.hour, .minute, .second], from: now)
        let endComponents = calendar.dateComponents([.hour, .minute, .second], from: endTime)
        
        let schedule = DeviceActivitySchedule(
            intervalStart: startComponents,
            intervalEnd: endComponents,
            repeats: false,
            warningTime: DateComponents(minute: Int(warningMinutes))
        )
        
        // Load app selection for events
        guard let data = UserDefaults.standard.data(forKey: "selectedApps"),
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else {
            reject("NO_SELECTION", "No apps selected for monitoring", nil)
            return
        }
        
        // Create threshold event - triggers when time limit is reached
        // The threshold is the TOTAL allowed time (duration in minutes)
        let thresholdComponents = DateComponents(minute: Int(durationMinutes))
        
        let expiredEvent = DeviceActivityEvent(
            applications: selection.applicationTokens,
            categories: selection.categoryTokens,
            webDomains: selection.webDomainTokens,
            threshold: thresholdComponents
        )
        
        // Create warning event (e.g., 5 minutes before expiry)
        let warningThreshold = DateComponents(minute: max(1, Int(durationMinutes - warningMinutes)))
        let warningEvent = DeviceActivityEvent(
            applications: selection.applicationTokens,
            categories: selection.categoryTokens,
            webDomains: selection.webDomainTokens,
            threshold: warningThreshold
        )
        
        do {
            // Stop any existing monitoring first
            activityCenter.stopMonitoring([.blockingSession])
            
            // Start monitoring with the new schedule and events
            try activityCenter.startMonitoring(
                .blockingSession,
                during: schedule,
                events: [
                    .timerExpired: expiredEvent,
                    .timerWarning: warningEvent
                ]
            )
            
            // Store monitoring state
            sharedDefaults?.set(true, forKey: "isMonitoring")
            sharedDefaults?.set(endTime.timeIntervalSince1970, forKey: "monitoringEndTime")
            sharedDefaults?.set(durationMinutes, forKey: "monitoringDurationMinutes")
            
            print("✅ [PhoenixAppBlocker] Monitoring started successfully")
            
            resolve([
                "success": true,
                "endTime": endTime.timeIntervalSince1970 * 1000,
                "durationMinutes": durationMinutes
            ])
            
        } catch {
            print("❌ [PhoenixAppBlocker] Failed to start monitoring: \(error)")
            reject("MONITOR_ERROR", "Failed to start activity monitoring: \(error.localizedDescription)", error)
        }
    }
    
    /// Stop monitoring app usage
    @objc(stopMonitoring:rejecter:)
    func stopMonitoring(_ resolve: @escaping RCTPromiseResolveBlock,
                        rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        activityCenter.stopMonitoring([.blockingSession])
        
        // Clear monitoring state
        sharedDefaults?.set(false, forKey: "isMonitoring")
        sharedDefaults?.removeObject(forKey: "monitoringEndTime")
        sharedDefaults?.removeObject(forKey: "timerExpiredWhileInApp")
        
        print("🛑 [PhoenixAppBlocker] Monitoring stopped")
        
        resolve(["success": true])
    }
    
    /// Check if monitoring is active
    @objc(getMonitoringStatus:rejecter:)
    func getMonitoringStatus(_ resolve: @escaping RCTPromiseResolveBlock,
                             rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        let activities = activityCenter.activities
        let isMonitoring = activities.contains(.blockingSession)
        let endTime = sharedDefaults?.double(forKey: "monitoringEndTime") ?? 0
        let timerExpired = sharedDefaults?.bool(forKey: "timerExpiredWhileInApp") ?? false
        
        resolve([
            "isMonitoring": isMonitoring,
            "endTime": endTime > 0 ? endTime * 1000 : NSNull(),
            "timerExpiredWhileInApp": timerExpired
        ])
    }
    
    /// Clear the "timer expired" flag after handling it
    @objc(clearTimerExpiredFlag:rejecter:)
    func clearTimerExpiredFlag(_ resolve: @escaping RCTPromiseResolveBlock,
                               rejecter reject: @escaping RCTPromiseRejectBlock) {
        sharedDefaults?.set(false, forKey: "timerExpiredWhileInApp")
        resolve(["success": true])
    }
    
    /// Sync app selection to shared defaults for extension access
    private func syncSelectionToSharedDefaults() {
        if let data = UserDefaults.standard.data(forKey: "selectedApps") {
            sharedDefaults?.set(data, forKey: "selectedApps")
            print("📱 [PhoenixAppBlocker] Synced app selection to shared defaults")
        }
    }
}

// MARK: - App Picker View Controller

class AppPickerViewController: UIHostingController<AppPickerView> {
    var onSelectionComplete: ((FamilyActivitySelection) -> Void)?
    var onCancel: (() -> Void)?
    
    init() {
        let view = AppPickerView()
        super.init(rootView: view)
        
        self.rootView = AppPickerView(
            onSave: { [weak self] selection in
                self?.dismiss(animated: true) {
                    self?.onSelectionComplete?(selection)
                }
            },
            onCancel: { [weak self] in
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
    
    var onSave: ((FamilyActivitySelection) -> Void)?
    var onCancel: (() -> Void)?
    
    init(onSave: ((FamilyActivitySelection) -> Void)? = nil, onCancel: (() -> Void)? = nil) {
        self.onSave = onSave
        self.onCancel = onCancel
        
        // Load existing selection
        if let data = UserDefaults.standard.data(forKey: "selectedApps"),
           let existingSelection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) {
            _selection = State(initialValue: existingSelection)
        }
    }
    
    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                Button("Cancel") {
                    onCancel?()
                }
                .foregroundColor(.red)
                
                Spacer()
                
                Text("Select Apps to Block")
                    .font(.headline)
                    .foregroundColor(.white)
                
                Spacer()
                
                Button("Save") {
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
    }
}

