const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

const loadData = (filename) => {
    const filePath = path.join(DATA_DIR, filename);
    if (!fs.existsSync(filePath)) {
        return [];
    }
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (e) {
        return [];
    }
};

const saveData = (filename, data) => {
    const filePath = path.join(DATA_DIR, filename);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
};

const getLevel = (studentCount) => {
    if (studentCount >= 3) return '铂金';
    if (studentCount >= 2) return '黄金';
    if (studentCount >= 1) return '白银';
    return '无等级';
};

const getNextLevelStudentCount = (currentLevel) => {
    switch (currentLevel) {
        case '无等级': return 1;
        case '白银': return 2;
        case '黄金': return 3;
        default: return 0;
    }
};

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.post('/api/register', (req, res) => {
    const { username, password, role, name, phone } = req.body;
    
    if (!username || !password || !role) {
        return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    
    const users = loadData('users.json');
    
    if (users.find(u => u.username === username)) {
        return res.status(400).json({ success: false, message: '用户名已存在' });
    }
    
    const newUser = {
        id: uuidv4(),
        username,
        password,
        role,
        name: name || username,
        phone: phone || '',
        createdAt: new Date().toISOString()
    };
    
    users.push(newUser);
    saveData('users.json', users);
    
    if (role === 'trainer') {
        const trainers = loadData('trainers.json');
        const newTrainer = {
            id: newUser.id,
            userId: newUser.id,
            name: newUser.name,
            level: '无等级',
            studentCount: 0,
            totalStudentsEver: 0,
            bakingTime: '',
            tuition: 0,
            works: [],
            currentStudents: [],
            isVisible: true,
            createdAt: new Date().toISOString()
        };
        trainers.push(newTrainer);
        saveData('trainers.json', trainers);
    } else if (role === 'student') {
        const students = loadData('students.json');
        const newStudent = {
            id: newUser.id,
            userId: newUser.id,
            name: newUser.name,
            phone: newUser.phone || '',
            trainerId: null,
            status: 'waiting',
            paid: false,
            certificates: [],
            createdAt: new Date().toISOString()
        };
        students.push(newStudent);
        saveData('students.json', students);
    }
    
    res.json({ success: true, user: { id: newUser.id, username: newUser.username, role: newUser.role, name: newUser.name } });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
        return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    
    const users = loadData('users.json');
    const user = users.find(u => u.username === username && u.password === password);
    
    if (!user) {
        return res.status(401).json({ success: false, message: '用户名或密码错误' });
    }
    
    let profile = null;
    if (user.role === 'trainer') {
        const trainers = loadData('trainers.json');
        profile = trainers.find(t => t.userId === user.id);
    } else if (user.role === 'student') {
        const students = loadData('students.json');
        profile = students.find(s => s.userId === user.id);
    }
    
    res.json({ 
        success: true, 
        user: { 
            id: user.id, 
            username: user.username, 
            role: user.role, 
            name: user.name,
            phone: user.phone
        },
        profile
    });
});

app.get('/api/trainers', (req, res) => {
    const trainers = loadData('trainers.json');
    const visibleTrainers = trainers.filter(t => t.isVisible && t.currentStudents.length < 3);
    
    visibleTrainers.forEach(trainer => {
        trainer.level = getLevel(trainer.totalStudentsEver);
    });
    
    res.json({ success: true, trainers: visibleTrainers });
});

app.get('/api/trainers/:id', (req, res) => {
    const { id } = req.params;
    const trainers = loadData('trainers.json');
    const trainer = trainers.find(t => t.id === id);
    
    if (!trainer) {
        return res.status(404).json({ success: false, message: '培训师不存在' });
    }
    
    trainer.level = getLevel(trainer.totalStudentsEver);
    res.json({ success: true, trainer });
});

app.put('/api/trainers/:id', (req, res) => {
    const { id } = req.params;
    const { bakingTime, tuition, works } = req.body;
    
    const trainers = loadData('trainers.json');
    const trainerIndex = trainers.findIndex(t => t.id === id);
    
    if (trainerIndex === -1) {
        return res.status(404).json({ success: false, message: '培训师不存在' });
    }
    
    if (bakingTime !== undefined) trainers[trainerIndex].bakingTime = bakingTime;
    if (tuition !== undefined) trainers[trainerIndex].tuition = tuition;
    if (works !== undefined) trainers[trainerIndex].works = works;
    
    trainers[trainerIndex].level = getLevel(trainers[trainerIndex].totalStudentsEver);
    saveData('trainers.json', trainers);
    
    res.json({ success: true, trainer: trainers[trainerIndex] });
});

app.get('/api/trainers/:id/students', (req, res) => {
    const { id } = req.params;
    const trainers = loadData('trainers.json');
    const trainer = trainers.find(t => t.id === id);
    
    if (!trainer) {
        return res.status(404).json({ success: false, message: '培训师不存在' });
    }
    
    const students = loadData('students.json');
    const currentStudents = students.filter(s => trainer.currentStudents.includes(s.id));
    
    res.json({ success: true, students: currentStudents });
});

app.post('/api/students/:studentId/select-trainer', (req, res) => {
    const { studentId } = req.params;
    const { trainerId } = req.body;
    
    const students = loadData('students.json');
    const studentIndex = students.findIndex(s => s.id === studentId);
    
    if (studentIndex === -1) {
        return res.status(404).json({ success: false, message: '学员不存在' });
    }
    
    if (students[studentIndex].trainerId) {
        return res.status(400).json({ success: false, message: '您已选择培训师，无法重复选择' });
    }
    
    const trainers = loadData('trainers.json');
    const trainerIndex = trainers.findIndex(t => t.id === trainerId);
    
    if (trainerIndex === -1) {
        return res.status(404).json({ success: false, message: '培训师不存在' });
    }
    
    if (trainers[trainerIndex].currentStudents.length >= 3) {
        return res.status(400).json({ success: false, message: '该培训师已达到学生上限' });
    }
    
    students[studentIndex].trainerId = trainerId;
    students[studentIndex].status = 'selected';
    saveData('students.json', students);
    
    trainers[trainerIndex].currentStudents.push(studentId);
    if (trainers[trainerIndex].currentStudents.length >= 3) {
        trainers[trainerIndex].isVisible = false;
    }
    saveData('trainers.json', trainers);
    
    res.json({ success: true, message: '已成功选择培训师，请进行缴费' });
});

app.post('/api/students/:studentId/pay', (req, res) => {
    const { studentId } = req.params;
    
    const students = loadData('students.json');
    const studentIndex = students.findIndex(s => s.id === studentId);
    
    if (studentIndex === -1) {
        return res.status(404).json({ success: false, message: '学员不存在' });
    }
    
    if (students[studentIndex].paid) {
        return res.status(400).json({ success: false, message: '您已完成缴费' });
    }
    
    if (!students[studentIndex].trainerId) {
        return res.status(400).json({ success: false, message: '请先选择培训师' });
    }
    
    students[studentIndex].paid = true;
    students[studentIndex].status = 'training';
    
    const trainers = loadData('trainers.json');
    const trainerIndex = trainers.findIndex(t => t.id === students[studentIndex].trainerId);
    
    if (trainerIndex !== -1) {
        trainers[trainerIndex].totalStudentsEver += 1;
        trainers[trainerIndex].level = getLevel(trainers[trainerIndex].totalStudentsEver);
        saveData('trainers.json', trainers);
    }
    
    saveData('students.json', students);
    
    res.json({ success: true, message: '缴费成功，开始培训' });
});

app.post('/api/trainers/:trainerId/issue-certificate', (req, res) => {
    const { trainerId } = req.params;
    const { studentId, certificateName, issueDate } = req.body;
    
    const trainers = loadData('trainers.json');
    const trainerIndex = trainers.findIndex(t => t.id === trainerId);
    
    if (trainerIndex === -1) {
        return res.status(404).json({ success: false, message: '培训师不存在' });
    }
    
    const students = loadData('students.json');
    const studentIndex = students.findIndex(s => s.id === studentId);
    
    if (studentIndex === -1) {
        return res.status(404).json({ success: false, message: '学员不存在' });
    }
    
    if (students[studentIndex].trainerId !== trainerId) {
        return res.status(403).json({ success: false, message: '该学员不属于您' });
    }
    
    const certificate = {
        id: uuidv4(),
        studentId,
        trainerId,
        trainerName: trainers[trainerIndex].name,
        studentName: students[studentIndex].name,
        certificateName: certificateName || '蛋糕烘焙培训结业证书',
        issueDate: issueDate || new Date().toISOString().split('T')[0],
        createdAt: new Date().toISOString()
    };
    
    students[studentIndex].certificates.push(certificate);
    students[studentIndex].status = 'graduated';
    saveData('students.json', students);
    
    const studentIdxInTrainer = trainers[trainerIndex].currentStudents.indexOf(studentId);
    if (studentIdxInTrainer !== -1) {
        trainers[trainerIndex].currentStudents.splice(studentIdxInTrainer, 1);
    }
    
    if (trainers[trainerIndex].currentStudents.length < 3) {
        trainers[trainerIndex].isVisible = true;
    }
    
    saveData('trainers.json', trainers);
    
    res.json({ success: true, message: '证书发放成功，学员已毕业', certificate });
});

app.get('/api/students/:id', (req, res) => {
    const { id } = req.params;
    const students = loadData('students.json');
    const student = students.find(s => s.id === id);
    
    if (!student) {
        return res.status(404).json({ success: false, message: '学员不存在' });
    }
    
    let trainerInfo = null;
    if (student.trainerId) {
        const trainers = loadData('trainers.json');
        const trainer = trainers.find(t => t.id === student.trainerId);
        if (trainer) {
            trainerInfo = {
                id: trainer.id,
                name: trainer.name,
                level: getLevel(trainer.totalStudentsEver),
                tuition: trainer.tuition
            };
        }
    }
    
    res.json({ success: true, student, trainer: trainerInfo });
});

app.listen(PORT, () => {
    console.log(`蛋糕培训管理系统已启动，访问地址: http://localhost:${PORT}`);
});
