# 🗂️ GroupTab: Save Tabs as Groups

GroupTab is a Chrome extension that saves your open tabs as a named group and opens them again later as regular tabs, without Chrome's colored tab groups. Each group is stored as a folder in your bookmarks, so your groups stay with your Chrome bookmarks (including sync, if you use it) and remain there even if you remove the extension.

## ✨ Key Features

* **Save All or Selected Tabs:** Save every tab in the current window, or Ctrl/Shift-click tabs to save only some of them.
* **Open in One Click:** One click reopens every tab in a saved group as regular tabs. No Chrome tab group is created.
* **Add or Replace Tabs:** Add the tabs you have open to an existing group (tabs already in it are skipped), or replace its contents.
* **Rename and Delete:** Every group card shows Add, Replace, Rename, and Delete buttons, so each action is one click away. Replacing and deleting ask for confirmation first.
* **Search:** A search box appears once you have five or more groups.
* **Stored as Bookmarks:** Groups live in a "GroupTab" folder in your bookmarks. Nothing is sent to a server.
* **Light and Dark Mode:** The popup follows your system theme.

## 💻 Application Preview

![Popup in Light Mode](./previews/popup-light.png)

*Popup in light mode.*

![Popup in Dark Mode](./previews/popup-dark.png)

*Popup in dark mode.*

![Group Actions](./previews/group-actions.png)

*Actions for a saved group.*

## 🛠️ Tech Stack

The main technologies used in this project include:

* **Chrome Extension:**
    * Manifest V3
    * HTML5 and CSS
    * Vanilla JavaScript (ES6+)
    * Chrome APIs: `tabs`, `bookmarks`, and `favicon`

*This extension runs entirely in your browser and does not require a backend or database.*

## ⚙️ Installation & Setup

Follow these steps to load the extension in Chrome:

1.  **Clone this repository:**
    ```bash
    git clone https://github.com/fandipres/grouptab.git
    cd grouptab
    ```

2.  **Load the extension:**

    Open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked**, and select the `grouptab` folder.

3.  Pin GroupTab from the extensions menu (the puzzle icon) so it stays in your toolbar.

After you change the code, click the reload button on the GroupTab card in `chrome://extensions`.

## 🔗 Links

* **Repository:** [github.com/fandipres/grouptab](https://github.com/fandipres/grouptab)

## 📄 License

This project is licensed under the [MIT License](https://opensource.org/licenses/MIT).
