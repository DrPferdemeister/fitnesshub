import SwiftUI

struct ActivityEditor: View {
    let item: EditorItem
    @ObservedObject var model: DashboardModel
    @Environment(\.dismiss) private var dismiss
    @State private var draft: ActivityDraft
    @State private var didTry = false

    init(item: EditorItem, model: DashboardModel) {
        self.item = item
        self.model = model
        _draft = State(initialValue: ActivityDraft(name: item.activity?.name ?? "",
                                                  color: item.activity?.color ?? ActivityDraft.palette[0]))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Panel {
                        Text("Name").font(.headline)
                        TextField("z. B. Dehnen", text: $draft.name)
                            .padding(12)
                            .background(HubTheme.background, in: RoundedRectangle(cornerRadius: 8))
                            .accessibilityIdentifier("activityName")
                        Text("Maximal 100 Zeichen.").font(.caption).foregroundStyle(HubTheme.secondary)
                    }
                    Panel {
                        Text("Farbe").font(.headline)
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 44))], spacing: 10) {
                            ForEach(ActivityDraft.palette, id: \.self) { hex in
                                Button {
                                    draft.color = hex
                                } label: {
                                    Circle().fill(HubTheme.color(hex))
                                        .overlay {
                                            if draft.color.caseInsensitiveCompare(hex) == .orderedSame {
                                                Image(systemName: "checkmark").font(.headline).foregroundStyle(.white)
                                            }
                                        }.frame(width: 44, height: 44)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("Farbe " + hex)
                            }
                        }
                        TextField("#3FB950", text: $draft.color)
                            .textInputAutocapitalization(.characters).autocorrectionDisabled()
                            .padding(12).background(HubTheme.background, in: RoundedRectangle(cornerRadius: 8))
                            .accessibilityLabel("Hex-Farbcode")
                        if !draft.isValid && !draft.name.isEmpty {
                            Text("Bitte Namen und sechsstelligen Hex-Farbcode prüfen.").font(.caption).foregroundStyle(.orange)
                        }
                    }
                    if didTry, let error = model.errorMessage {
                        Text(error).font(.footnote).foregroundStyle(.orange)
                    }
                    Button {
                        didTry = true
                        Task {
                            if await model.save(id: item.id, existing: item.activity != nil, draft: draft) {
                                dismiss()
                            }
                        }
                    } label: {
                        HStack {
                            if model.isBusy { ProgressView() }
                            Text("Speichern")
                        }.frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!draft.isValid || model.isBusy || !model.hasLoaded)
                }.padding(16)
            }
            .background(HubTheme.background)
            .navigationTitle(item.activity == nil ? "Neue Aktivität" : "Aktivität bearbeiten")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }.disabled(model.isBusy)
                }
            }
            .interactiveDismissDisabled(model.isBusy)
        }
    }
}
