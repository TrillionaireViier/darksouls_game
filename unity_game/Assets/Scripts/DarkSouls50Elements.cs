using System;
using System.Text;
using UnityEngine;

namespace DarkSouls
{
    public enum ElementExportFormat
    {
        Json,
        Csv,
        Markdown,
        Yaml,
        Xml
    }

    public enum DarkSoulsElement
    {
        // Original 50 (V80)
        Physical, Fire, ChaosFire, BlackFlame, Lightning,
        AncientRedLightning, FrozenLightning, Frostbite, Magic, PrimevalSorcery,
        Gravity, Bloodflame, ScarletRot, DeathBlight, Poison,
        Toxic, Hemorrhage, FrenziedFlame, EternalSleep, Holy,
        GoldenOrder, DestinedDeath, Dark, Abyssal, Moonlight,
        DarkMoon, Cinder, Ash, Soul, Ghostflame,
        Crystal, Dragonfire, Magma, Storm, Wind,
        Earth, Stone, Iron, Mercury, Cosmic,
        Astral, Nightmare, Blood, Vermin, Insight,
        Spirit, Mortal, Divine, Primordial, Eclipse,

        // +40 More Elements = 90 Total (V81)
        Sunfire, Starlight, Void, Nether, Aether,
        Radiant, Shadow, Umbral, Spectral, Necrotic,
        Blight, Plague, Venom, Acid, Frostburn,
        Glacial, Tempest, Thunder, Gale, Quake,
        Obsidian, Amber, Scarlet, Crimson, Violet,
        Indigo, Cerulean, Emerald, Golden, Silver,
        Bronze, Copper, Titanium, Adamant, Mithril,
        Runic, Arcane, Eldritch, Sacred, Profane
    }

    /// <summary>
    /// 90 Elemental Affinities + Multi-Format Exporter (JSON, CSV, Markdown, YAML, XML) (Build V81).
    /// Cycle active element with [G], cycle export format & log with [H].
    /// </summary>
    public class DarkSouls50Elements : MonoBehaviour
    {
        public DarkSoulsElement ActiveElement { get; private set; } = DarkSoulsElement.Fire;
        public ElementExportFormat ActiveFormat { get; private set; } = ElementExportFormat.Json;
        public int TotalElementsCount => Enum.GetValues(typeof(DarkSoulsElement)).Length; // 90

        public float GetElementDamageMultiplier(DarkSoulsElement el)
        {
            int idx = (int)el;
            return 1.0f + (idx % 10) * 0.06f + (idx / 10) * 0.08f;
        }

        public string ExportElements(ElementExportFormat format)
        {
            var all = (DarkSoulsElement[])Enum.GetValues(typeof(DarkSoulsElement));
            var sb = new StringBuilder();

            switch (format)
            {
                case ElementExportFormat.Json:
                    sb.AppendLine("[");
                    for (int i = 0; i < all.Length; i++)
                    {
                        string comma = (i < all.Length - 1) ? "," : "";
                        sb.AppendLine($"  {{\"id\":{i + 1},\"name\":\"{all[i]}\",\"mult\":{GetElementDamageMultiplier(all[i]):0.00}}}{comma}");
                    }
                    sb.AppendLine("]");
                    break;
                case ElementExportFormat.Csv:
                    sb.AppendLine("id,name,multiplier");
                    for (int i = 0; i < all.Length; i++)
                        sb.AppendLine($"{i + 1},{all[i]},{GetElementDamageMultiplier(all[i]):0.00}");
                    break;
                case ElementExportFormat.Markdown:
                    sb.AppendLine("| ID | Element | Multiplier |");
                    sb.AppendLine("|---:|---|---:|");
                    for (int i = 0; i < all.Length; i++)
                        sb.AppendLine($"| {i + 1} | {all[i]} | x{GetElementDamageMultiplier(all[i]):0.00} |");
                    break;
                case ElementExportFormat.Yaml:
                    sb.AppendLine("elements:");
                    for (int i = 0; i < all.Length; i++)
                        sb.AppendLine($"  - id: {i + 1}\n    name: {all[i]}\n    mult: {GetElementDamageMultiplier(all[i]):0.00}");
                    break;
                case ElementExportFormat.Xml:
                    sb.AppendLine("<elements>");
                    for (int i = 0; i < all.Length; i++)
                        sb.AppendLine($"  <element id=\"{i + 1}\" name=\"{all[i]}\" mult=\"{GetElementDamageMultiplier(all[i]):0.00}\" />");
                    sb.AppendLine("</elements>");
                    break;
            }
            return sb.ToString();
        }

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.G))
            {
                int next = ((int)ActiveElement + 1) % TotalElementsCount;
                ActiveElement = (DarkSoulsElement)next;
                var hud = FindFirstObjectByType<DarkSoulsHUD>();
                if (hud != null)
                    hud.ShowNotification($"ELEMENT [{next + 1}/{TotalElementsCount}]: {ActiveElement.ToString().ToUpper()} (x{GetElementDamageMultiplier(ActiveElement):0.00})");
            }

            if (Input.GetKeyDown(KeyCode.H))
            {
                ActiveFormat = (ElementExportFormat)(((int)ActiveFormat + 1) % 5);
                string formatted = ExportElements(ActiveFormat);
                Debug.Log($"[DarkSoulsElements] Exported {TotalElementsCount} elements as {ActiveFormat}:\n{formatted}");
                var hud = FindFirstObjectByType<DarkSoulsHUD>();
                if (hud != null)
                    hud.ShowNotification($"EXPORTED {TotalElementsCount} ELEMENTS AS {ActiveFormat.ToString().ToUpper()}");
            }
        }
    }
}
