using System;
using System.Collections.Generic;
using UnityEngine;

namespace DarkSouls
{
    public enum DarkSoulsElement
    {
        Physical, Fire, ChaosFire, BlackFlame, Lightning,
        AncientRedLightning, FrozenLightning, Frostbite, Magic, PrimevalSorcery,
        Gravity, Bloodflame, ScarletRot, DeathBlight, Poison,
        Toxic, Hemorrhage, FrenziedFlame, EternalSleep, Holy,
        GoldenOrder, DestinedDeath, Dark, Abyssal, Moonlight,
        DarkMoon, Cinder, Ash, Soul, Ghostflame,
        Crystal, Dragonfire, Magma, Storm, Wind,
        Earth, Stone, Iron, Mercury, Cosmic,
        Astral, Nightmare, Blood, Vermin, Insight,
        Spirit, Mortal, Divine, Primordial, Eclipse
    }

    /// <summary>
    /// 50 Elemental Affinities & Status Buildup System (Build V80).
    /// Cycle active element with [G].
    /// </summary>
    public class DarkSouls50Elements : MonoBehaviour
    {
        public DarkSoulsElement ActiveElement { get; private set; } = DarkSoulsElement.Fire;
        public int TotalElementsCount => 50;

        public float GetElementDamageMultiplier(DarkSoulsElement el)
        {
            int idx = (int)el;
            return 1.0f + (idx % 10) * 0.06f + (idx / 10) * 0.08f;
        }

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.G))
            {
                int next = ((int)ActiveElement + 1) % 50;
                ActiveElement = (DarkSoulsElement)next;
                var hud = FindFirstObjectByType<DarkSoulsHUD>();
                if (hud != null)
                {
                    hud.ShowNotification($"ELEMENT [{next + 1}/50]: {ActiveElement.ToString().ToUpper()} (x{GetElementDamageMultiplier(ActiveElement):0.00})");
                }
            }
        }
    }
}
